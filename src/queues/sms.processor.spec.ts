import { RmqContext } from '@nestjs/microservices';

import { SmsService } from '@/documents/sms/sms.service';
import { DeadLetterService } from './dead-letter.service';
import { SmsProcessor } from './sms.processor';

describe('SmsProcessor', () => {
  const payload = { to: '+254711000000', message: 'Hi' };
  let sendSms: ReturnType<typeof vi.fn>;
  let publishSmsDeadLetter: ReturnType<typeof vi.fn>;
  let channel: {
    ack: ReturnType<typeof vi.fn>;
    nack: ReturnType<typeof vi.fn>;
    sendToQueue: ReturnType<typeof vi.fn>;
  };
  let processor: SmsProcessor;

  const buildContext = (headers: Record<string, unknown> = {}) => {
    const message = {
      content: Buffer.from(
        JSON.stringify({ pattern: 'sms_queue', data: payload }),
      ),
      fields: {
        deliveryTag: 1,
        redelivered: false,
        routingKey: 'kodipoint_queue',
      },
      properties: { contentType: 'application/json', headers },
    };
    return {
      message,
      context: {
        getChannelRef: () => channel,
        getMessage: () => message,
      } as unknown as RmqContext,
    };
  };

  beforeEach(() => {
    sendSms = vi.fn();
    publishSmsDeadLetter = vi.fn().mockResolvedValue(undefined);
    channel = { ack: vi.fn(), nack: vi.fn(), sendToQueue: vi.fn() };
    processor = new SmsProcessor(
      { sendSms } as unknown as SmsService,
      { publishSmsDeadLetter } as unknown as DeadLetterService,
    );
  });

  it('republishes a temporary failure with an incremented retry count', async () => {
    sendSms.mockResolvedValue({
      success: false,
      error: 'SMS rejected by provider: InternalServerError',
      retryable: true,
    });
    const { context, message } = buildContext({ 'x-retry-count': 1 });

    await processor.sendSms(payload, context);

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      'kodipoint_queue',
      message.content,
      expect.objectContaining({
        persistent: true,
        headers: { 'x-retry-count': 2 },
      }),
    );
    expect(channel.ack).toHaveBeenCalledWith(message);
    expect(publishSmsDeadLetter).not.toHaveBeenCalled();
  });

  it('dead-letters a temporary failure once retries are exhausted', async () => {
    sendSms.mockResolvedValue({
      success: false,
      error: 'SMS rejected by provider: InternalServerError',
      retryable: true,
    });
    const { context, message } = buildContext({ 'x-retry-count': 3 });

    await processor.sendSms(payload, context);

    expect(channel.sendToQueue).not.toHaveBeenCalled();
    expect(publishSmsDeadLetter).toHaveBeenCalledWith(
      payload,
      'SMS rejected by provider: InternalServerError',
    );
    expect(channel.ack).toHaveBeenCalledWith(message);
  });

  it('dead-letters a permanent rejection without retrying', async () => {
    sendSms.mockResolvedValue({
      success: false,
      error: 'SMS rejected by provider: UserInBlackList',
      retryable: false,
    });
    const { context } = buildContext();

    await processor.sendSms(payload, context);

    expect(channel.sendToQueue).not.toHaveBeenCalled();
    expect(publishSmsDeadLetter).toHaveBeenCalled();
  });

  it('requeues the original when republishing fails', async () => {
    sendSms.mockResolvedValue({
      success: false,
      error: 'SMS rejected by provider: GatewayError',
      retryable: true,
    });
    channel.sendToQueue.mockImplementation(() => {
      throw new Error('Channel closed');
    });
    const { context, message } = buildContext();

    await processor.sendSms(payload, context);

    expect(channel.nack).toHaveBeenCalledWith(message, false, true);
    expect(channel.ack).not.toHaveBeenCalled();
  });
});
