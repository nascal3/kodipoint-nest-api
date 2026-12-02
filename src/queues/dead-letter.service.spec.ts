import { EventEmitter } from 'node:events';

const channel = Object.assign(new EventEmitter(), { publish: vi.fn() });
const connection = Object.assign(new EventEmitter(), {
  createChannel: vi.fn(() => channel),
  close: vi.fn(),
});
const connect = vi.fn((_urls: string[]) => connection);

vi.mock('amqp-connection-manager', () => ({
  connect: (urls: string[]) => connect(urls),
}));

import { DeadLetterService } from './dead-letter.service';

describe('DeadLetterService', () => {
  const originalUrl = process.env.RABBITMQ_URL;
  let service: DeadLetterService;

  beforeEach(() => {
    channel.removeAllListeners();
    connection.removeAllListeners();
    channel.publish.mockReset();
    connect.mockClear();
    service = new DeadLetterService();
  });

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.RABBITMQ_URL;
    } else {
      process.env.RABBITMQ_URL = originalUrl;
    }
  });

  it('falls back to localhost when RABBITMQ_URL is blank', () => {
    process.env.RABBITMQ_URL = '';

    service.onModuleInit();

    expect(connect).toHaveBeenCalledWith(['amqp://localhost:5672']);
  });

  it('handles topology setup errors and rejects publication', async () => {
    service.onModuleInit();

    expect(() =>
      channel.emit('error', new Error('ACCESS_REFUSED'), { name: 'dlq' }),
    ).not.toThrow();
    await expect(
      service.publishEmailDeadLetter({ to: 'tenant@example.com' }, 'failed'),
    ).rejects.toThrow('Dead-letter topology is not ready: ACCESS_REFUSED');
    expect(channel.publish).not.toHaveBeenCalled();
  });

  it('publishes persistent dead letters once the topology is ready', async () => {
    service.onModuleInit();
    channel.emit('connect');

    await service.publishSmsDeadLetter({ to: '+254711000000' }, 'rejected');

    expect(channel.publish).toHaveBeenCalledWith(
      'kodipoint_dlx',
      'sms',
      expect.objectContaining({ error: 'rejected' }),
      expect.objectContaining({ persistent: true }),
    );
  });
});
