const send = vi.fn();

vi.mock('africastalking', () => ({
  default: () => ({ SMS: { send } }),
}));

import { SmsService } from './sms.service';

describe('SmsService', () => {
  let service: SmsService;

  beforeEach(() => {
    process.env.AFRICASTALKING_USERNAME = 'sandbox';
    process.env.AFRICASTALKING_API_KEY = 'test-key';
    send.mockReset();
    service = new SmsService();
  });

  it('acknowledges an accepted recipient', async () => {
    send.mockResolvedValue({
      SMSMessageData: {
        Message: 'Sent to 1/1 Total Cost: KES 0.8000',
        Recipients: [
          {
            statusCode: 101,
            number: '+254711000000',
            status: 'Success',
            cost: 'KES 0.8000',
            messageId: 'ATXid_1',
          },
        ],
      },
    });

    const result = await service.sendSms({
      to: '+254711000000',
      message: 'Hi',
    });

    expect(result).toEqual({ success: true, messageId: 'ATXid_1' });
  });

  it('fails when the provider rejects the recipient', async () => {
    send.mockResolvedValue({
      SMSMessageData: {
        Message: 'Sent to 0/1 Total Cost: 0',
        Recipients: [
          {
            statusCode: 406,
            number: '+254711000000',
            status: 'UserInBlackList',
            cost: '0',
            messageId: 'None',
          },
        ],
      },
    });

    const result = await service.sendSms({
      to: '+254711000000',
      message: 'Hi',
    });

    expect(result).toEqual({
      success: false,
      error: 'SMS rejected by provider: UserInBlackList',
      retryable: false,
    });
  });

  it('marks a provider internal error as retryable', async () => {
    send.mockResolvedValue({
      SMSMessageData: {
        Message: 'Sent to 0/1 Total Cost: 0',
        Recipients: [
          {
            statusCode: 500,
            number: '+254711000000',
            status: 'InternalServerError',
            cost: '0',
            messageId: 'None',
          },
        ],
      },
    });

    const result = await service.sendSms({
      to: '+254711000000',
      message: 'Hi',
    });

    expect(result).toEqual({
      success: false,
      error: 'SMS rejected by provider: InternalServerError',
      retryable: true,
    });
  });

  it('fails when the provider returns no recipients', async () => {
    send.mockResolvedValue({
      SMSMessageData: { Message: 'InvalidSenderId', Recipients: [] },
    });

    const result = await service.sendSms({
      to: '+254711000000',
      message: 'Hi',
    });

    expect(result).toEqual({
      success: false,
      error: 'SMS rejected by provider: InvalidSenderId',
      retryable: false,
    });
  });
});
