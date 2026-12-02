import { ConfigService } from '@nestjs/config';
import { MailerMessageError, MailerService } from '@nestjs-modules/mailer';

import { EmailService } from './email.service';

describe('EmailService', () => {
  const originalResendKey = process.env.RESEND_KEY;
  const originalResendApiKey = process.env.RESEND_API_KEY;
  let sendMail: ReturnType<typeof vi.fn>;
  let service: EmailService;

  beforeEach(() => {
    delete process.env.RESEND_KEY;
    delete process.env.RESEND_API_KEY;
    sendMail = vi.fn();
    const config = new ConfigService({ MAIL_FROM: 'billing@example.com' });
    service = new EmailService(
      { sendMail } as unknown as MailerService,
      config,
    );
  });

  afterEach(() => {
    if (originalResendKey !== undefined) {
      process.env.RESEND_KEY = originalResendKey;
    }
    if (originalResendApiKey !== undefined) {
      process.env.RESEND_API_KEY = originalResendApiKey;
    }
  });

  it('constructs with SMTP-only configuration', () => {
    expect(service).toBeInstanceOf(EmailService);
  });

  it('returns a failure from Resend paths when no Resend key is configured', async () => {
    const result = await service.sendEmail({
      to: 'tenant@example.com',
      subject: 'Hello',
      text: 'Hi',
    });

    expect(result).toMatchObject({
      success: false,
      error: 'RESEND_KEY is not configured',
    });
  });

  it('marks a permanent Mailer validation error as not retryable', async () => {
    sendMail.mockRejectedValue(
      new MailerMessageError('Invalid address in `to`: "tenant.example.com"', {
        field: 'to',
      }),
    );

    const result = await service.send({
      to: 'tenant.example.com',
      subject: 'Hello',
      text: 'Hi',
    });

    expect(result).toMatchObject({ success: false, retryable: false });
  });

  it('keeps transport errors without a response code retryable', async () => {
    sendMail.mockRejectedValue(new Error('socket hang up'));

    const result = await service.send({
      to: 'tenant@example.com',
      subject: 'Hello',
      text: 'Hi',
    });

    expect(result).toMatchObject({ success: false, retryable: true });
  });
});
