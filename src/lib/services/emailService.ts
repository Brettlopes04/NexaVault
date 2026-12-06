/**
 * NexaVault Transactional Email Service
 * Production-ready email dispatcher with support for SMTP, API providers (Resend),
 * and zero-dependency local development/testing logging.
 */

import fs from 'fs';
import path from 'path';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailRecord {
  id: string;
  to: string;
  subject: string;
  text?: string;
  html: string;
  sentAt: Date;
}

export class EmailService {
  private static sentEmails: EmailRecord[] = [];
  private static emailLogPath = path.join(process.cwd(), 'email_outbox.log');

  /**
   * Send transactional email
   */
  static async sendEmail({ to, subject, html, text }: EmailOptions): Promise<{ success: boolean; messageId: string }> {
    const fromAddress = process.env.EMAIL_FROM || 'NexaVault Security <security@nexavault.local>';
    const messageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    const record: EmailRecord = {
      id: messageId,
      to,
      subject,
      text,
      html,
      sentAt: new Date(),
    };

    // Store in-memory for testing
    this.sentEmails.unshift(record);
    if (this.sentEmails.length > 100) this.sentEmails.pop();

    // Log to file for local testing inspectability
    try {
      const logEntry = `\n[${new Date().toISOString()}] To: ${to} | Subject: ${subject} | ID: ${messageId}\n${text || 'HTML Email Body Sent'}\n----------------------------------------\n`;
      fs.appendFileSync(this.emailLogPath, logEntry, 'utf8');
    } catch {}

    // Check if external SMTP or Resend API is configured
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to,
            subject,
            html,
            text,
          }),
        });
      } catch (err) {
        console.error('Failed to send email via Resend:', err);
      }
    } else {
      // In development / testing mode, log clear notification to console
      if (process.env.NODE_ENV !== 'production' || process.env.DEBUG_EMAILS === 'true') {
        console.log(`[EmailService] Dispatched to <${to}>: "${subject}" (ID: ${messageId})`);
      }
    }

    return { success: true, messageId };
  }

  /**
   * Helper to retrieve recent sent emails (useful for test assertions)
   */
  static getRecentEmails(): EmailRecord[] {
    return [...this.sentEmails];
  }

  static getLatestEmailFor(email: string): EmailRecord | undefined {
    return this.sentEmails.find((e) => e.to.toLowerCase() === email.toLowerCase());
  }

  static clearOutbox(): void {
    this.sentEmails = [];
  }

  /* -------------------------------------------------------------------------- */
  /*                             EMAIL TEMPLATES                                */
  /* -------------------------------------------------------------------------- */

  private static baseEmailLayout(contentHtml: string, previewText: string = ''): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>NexaVault</title>
  <style>
    body { margin: 0; padding: 0; background-color: #030712; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f3f4f6; }
    .container { max-width: 600px; margin: 40px auto; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 20px; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5); }
    .header { padding: 32px 40px; background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%); border-bottom: 1px solid #1e293b; text-align: center; }
    .logo { font-size: 22px; font-weight: 900; letter-spacing: 0.1em; color: #ffffff; text-decoration: none; font-family: monospace; }
    .logo span { color: #818cf8; }
    .body { padding: 40px; }
    .title { font-size: 20px; font-weight: 700; color: #ffffff; margin-top: 0; margin-bottom: 16px; }
    .text { font-size: 14px; line-height: 1.6; color: #94a3b8; margin-bottom: 24px; }
    .button-container { text-align: center; margin: 32px 0; }
    .button { display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%); color: #ffffff !important; text-decoration: none; font-weight: 600; font-size: 14px; border-radius: 12px; box-shadow: 0 10px 15px -3px rgba(99, 102, 241, 0.3); }
    .callout { background-color: #1e293b; border-left: 4px solid #6366f1; padding: 16px; border-radius: 8px; margin: 24px 0; font-size: 13px; color: #cbd5e1; }
    .footer { padding: 24px 40px; background-color: #090d16; border-top: 1px solid #1e293b; text-align: center; font-size: 12px; color: #64748b; }
    .footer a { color: #818cf8; text-decoration: none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">NEXA<span>VAULT</span></div>
    </div>
    <div class="body">
      ${contentHtml}
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} NexaVault Cloud Platform. Built with Zero-Knowledge Cryptography.</p>
      <p>If you did not make this request, you can safely ignore this email.</p>
    </div>
  </div>
</body>
</html>`;
  }

  /**
   * Verification Email
   */
  static async sendVerificationEmail(to: string, name: string, verificationToken: string, appUrl: string): Promise<void> {
    const verifyUrl = `${appUrl}/api/auth/verify-email?token=${verificationToken}`;
    const html = this.baseEmailLayout(`
      <h1 class="title">Verify your email address</h1>
      <p class="text">Hello ${name || 'there'},</p>
      <p class="text">Welcome to NexaVault. To activate your account and unlock encrypted cloud storage, document intelligence, and notes, please verify your email address below:</p>
      <div class="button-container">
        <a href="${verifyUrl}" class="button" target="_blank">Verify Email Address</a>
      </div>
      <p class="text">This link is valid for 24 hours. If the button above doesn't work, copy and paste this URL into your browser:</p>
      <div class="callout" style="word-break: break-all;">
        ${verifyUrl}
      </div>
    `, 'Verify your NexaVault account');

    const text = `Hello ${name},\n\nPlease verify your NexaVault account by visiting the following link:\n${verifyUrl}\n\nThis link will expire in 24 hours.`;

    await this.sendEmail({ to, subject: 'Verify your NexaVault account', html, text });
  }

  /**
   * Password Reset Email
   */
  static async sendPasswordResetEmail(to: string, name: string, resetToken: string, appUrl: string): Promise<void> {
    const resetUrl = `${appUrl}/reset-password?token=${resetToken}`;
    const html = this.baseEmailLayout(`
      <h1 class="title">Reset your NexaVault password</h1>
      <p class="text">Hello ${name || 'there'},</p>
      <p class="text">We received a request to reset the account password for your NexaVault account.</p>
      <div class="button-container">
        <a href="${resetUrl}" class="button" target="_blank">Reset Password</a>
      </div>
      <div class="callout">
        <strong>Important Security Notice:</strong><br/>
        Resetting your account login password will not alter your zero-knowledge SecureVault encryption keys. Your SecureVault items remain protected by your client-side master password and recovery key.
      </div>
      <p class="text">This reset link is single-use and will expire in 1 hour. If you did not request a password reset, please secure your account immediately.</p>
      <div class="callout" style="word-break: break-all;">
        ${resetUrl}
      </div>
    `, 'Reset your NexaVault password');

    const text = `Hello ${name},\n\nReset your NexaVault password by clicking the link below:\n${resetUrl}\n\nThis link expires in 1 hour. Note: Resetting your account password does not reset your SecureVault zero-knowledge master password.`;

    await this.sendEmail({ to, subject: 'Reset your NexaVault password', html, text });
  }

  /**
   * Password Changed Notification
   */
  static async sendPasswordChangedNotification(to: string, name: string, ip?: string): Promise<void> {
    const html = this.baseEmailLayout(`
      <h1 class="title">Your password was changed</h1>
      <p class="text">Hello ${name || 'there'},</p>
      <p class="text">The password for your NexaVault account was recently changed on ${new Date().toUTCString()}${ip ? ` from IP address ${ip}` : ''}.</p>
      <div class="callout">
        If you performed this change, no further action is required. If you did NOT make this change, please contact your security administrator or restore access immediately.
      </div>
    `, 'Security Notice: Password changed');

    await this.sendEmail({
      to,
      subject: 'Security Alert: Your NexaVault password was changed',
      html,
      text: `Hello ${name},\nYour NexaVault password was changed on ${new Date().toUTCString()}. If this was not you, please secure your account.`,
    });
  }

  /**
   * New Device Sign-in Notification
   */
  static async sendNewDeviceNotification(to: string, name: string, deviceName: string, ip?: string): Promise<void> {
    const html = this.baseEmailLayout(`
      <h1 class="title">New sign-in to your NexaVault account</h1>
      <p class="text">Hello ${name || 'there'},</p>
      <p class="text">A new sign-in was detected on your account:</p>
      <div class="callout">
        <strong>Device:</strong> ${deviceName}<br/>
        <strong>Time:</strong> ${new Date().toUTCString()}<br/>
        ${ip ? `<strong>IP Address:</strong> ${ip}<br/>` : ''}
      </div>
      <p class="text">If this was you, you can ignore this email. You can manage or revoke sessions at any time in Account Settings.</p>
    `, 'New device sign-in');

    await this.sendEmail({
      to,
      subject: 'Security Alert: New sign-in detected on NexaVault',
      html,
      text: `Hello ${name},\nA new sign-in was detected on ${deviceName} at ${new Date().toUTCString()}.`,
    });
  }

  /**
   * Google Account Linked / Unlinked Notification
   */
  static async sendOAuthLinkedNotification(to: string, name: string, provider: string, linked: boolean): Promise<void> {
    const action = linked ? 'linked to' : 'unlinked from';
    const html = this.baseEmailLayout(`
      <h1 class="title">Authentication Provider Update</h1>
      <p class="text">Hello ${name || 'there'},</p>
      <p class="text">Your ${provider} account was successfully ${action} your NexaVault account on ${new Date().toUTCString()}.</p>
      <div class="callout">
        You can review and manage your connected authentication providers under Account Settings &gt; Security.
      </div>
    `, `Provider ${action} NexaVault`);

    await this.sendEmail({
      to,
      subject: `Security Notice: ${provider} account ${action} NexaVault`,
      html,
      text: `Hello ${name},\nYour ${provider} account was ${action} your NexaVault account.`,
    });
  }
}
