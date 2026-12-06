/**
 * NexaVault Google OAuth 2.0 / OpenID Connect Service
 * Handles official Google identity token verification, OAuth handshake,
 * state/PKCE verification, and account linking.
 */

import { OAuth2Client, TokenPayload } from 'google-auth-library';
import crypto from 'crypto';

export interface GoogleUserIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export class GoogleAuthService {
  private static getClient(): OAuth2Client | null {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005'}/api/auth/oauth/google/callback`;

    if (!clientId || !clientSecret) {
      return null;
    }

    return new OAuth2Client(clientId, clientSecret, redirectUri);
  }

  /**
   * Check if Google OAuth credentials are fully configured in the environment
   */
  static isConfigured(): boolean {
    const id = process.env.GOOGLE_CLIENT_ID;
    const secret = process.env.GOOGLE_CLIENT_SECRET;
    return Boolean(id && secret && id.trim() !== '' && secret.trim() !== '' && !id.includes('your-google-client-id'));
  }

  /**
   * Generate authorization URL with PKCE challenge and state
   */
  static generateAuthUrl(redirectUriOverride?: string): { url: string; state: string; codeVerifier: string } {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    const redirectUri = redirectUriOverride || process.env.GOOGLE_REDIRECT_URI || `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005'}/api/auth/oauth/google/callback`;

    // 1. Generate cryptographic state for CSRF protection
    const state = crypto.randomBytes(24).toString('hex');

    // 2. Generate PKCE code verifier & S256 challenge
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'online',
      prompt: 'select_account',
    });

    return {
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      state,
      codeVerifier,
    };
  }

  /**
   * Exchange authorization code for tokens and verify the ID token
   */
  static async verifyAuthorizationCode(code: string, codeVerifier: string, redirectUriOverride?: string): Promise<GoogleUserIdentity> {
    const client = this.getClient();
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const redirectUri = redirectUriOverride || process.env.GOOGLE_REDIRECT_URI || `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005'}/api/auth/oauth/google/callback`;

    if (!client || !clientId) {
      throw new Error('Google OAuth is not configured on this server.');
    }

    // Exchange authorization code for tokens
    const { tokens } = await client.getToken({
      code,
      codeVerifier,
      redirect_uri: redirectUri,
    });

    if (!tokens.id_token) {
      throw new Error('No identity token returned by Google.');
    }

    // Verify ID token with official google-auth-library
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: clientId,
    });

    const payload: TokenPayload | undefined = ticket.getPayload();
    if (!payload) {
      throw new Error('Failed to extract Google user payload from verified ID token.');
    }

    // Validate claims
    if (!payload.sub) {
      throw new Error('Missing Google user identifier (sub).');
    }

    if (!payload.email) {
      throw new Error('Google did not provide an email address.');
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase().trim(),
      emailVerified: Boolean(payload.email_verified),
      name: payload.name || payload.given_name || payload.email.split('@')[0],
      picture: payload.picture,
    };
  }

  /**
   * Verify an ID Token directly (e.g. from Google One Tap / Credential button)
   */
  static async verifyIdToken(idToken: string): Promise<GoogleUserIdentity> {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw new Error('Google OAuth is not configured.');

    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken,
      audience: clientId,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new Error('Invalid Google ID token payload.');
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase().trim(),
      emailVerified: Boolean(payload.email_verified),
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture,
    };
  }

  /**
   * Configuration Guidance for Developers & Administrators
   */
  static getSetupInstructions(currentOrigin: string = 'http://localhost:3005') {
    return {
      title: 'Google OAuth 2.0 Setup Guide for NexaVault',
      steps: [
        '1. Go to Google Cloud Console (https://console.cloud.google.com).',
        '2. Create a new Google Cloud Project or select an existing one (e.g. "NexaVault Production").',
        '3. Navigate to "APIs & Services" > "OAuth consent screen". Choose "External" or "Internal", fill in App name ("NexaVault"), user support email, and developer contact info.',
        '4. Add Scopes: ".../auth/userinfo.email", ".../auth/userinfo.profile", and "openid".',
        '5. (If in Testing mode) Add your Google test email under "Test users".',
        '6. Navigate to "APIs & Services" > "Credentials" > click "Create Credentials" > "OAuth client ID".',
        '7. Select Application type: "Web application".',
        `8. Authorized JavaScript origins: Add "${currentOrigin}".`,
        `9. Authorized redirect URIs: Add "${currentOrigin}/api/auth/oauth/google/callback".`,
        '10. Click "Create" and copy your Client ID and Client Secret.',
        '11. Set them in your .env file:\n   GOOGLE_CLIENT_ID="<your-client-id>.apps.googleusercontent.com"\n   GOOGLE_CLIENT_SECRET="<your-client-secret>"\n   GOOGLE_REDIRECT_URI="' + currentOrigin + '/api/auth/oauth/google/callback"',
        '12. Restart the NexaVault server.',
      ],
    };
  }
}
