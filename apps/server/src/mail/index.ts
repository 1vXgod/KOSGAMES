import type { MailConfig } from '../config.js';
import type { Mailer } from './mailer.js';
import { ResendMailer } from './resend.js';
import { SmtpMailer } from './smtp.js';

export type { Mailer, MailMessage } from './mailer.js';
export { MemoryMailer } from './memory.js';

/** Picks the mail transport from configuration (MAIL_TRANSPORT=smtp|resend). */
export function createMailer(config: MailConfig): Mailer {
  if (config.transport === 'resend') {
    if (!config.resendApiKey)
      throw new Error('RESEND_API_KEY is required for the resend transport');
    return new ResendMailer(config.resendApiKey, config.from);
  }
  return new SmtpMailer(config.smtp, config.from);
}
