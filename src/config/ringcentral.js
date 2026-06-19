/**
 * src/config/ringcentral.js
 * ──────────────────────────
 * RingCentral app credentials.
 *
 * HOW TO FILL IN YOUR CREDENTIALS:
 *   1. Go to https://developers.ringcentral.com
 *   2. Create a new app (Platform Type: Mobile App / Native)
 *   3. Grant scopes: RingOut, ReadCallLog, VoIP Calling
 *   4. Copy Client ID and Client Secret here
 *
 * SECURITY NOTE:
 *   Do NOT commit real credentials. Use react-native-config for production:
 *     clientId:     Config.RC_CLIENT_ID,
 *     clientSecret: Config.RC_CLIENT_SECRET,
 *     username:     Config.RC_USERNAME,
 *     password:     Config.RC_PASSWORD,
 */

export const ringCentralConfig = Object.freeze({
  /**
   * Your RingCentral app's Client ID
   * Found in: RC Developer Console → Apps → Your App → Credentials
   */
  clientId: 'YOUR_RC_CLIENT_ID',          // ← replace this

  /**
   * Your RingCentral app's Client Secret
   */
  clientSecret: 'YOUR_RC_CLIENT_SECRET',  // ← replace this

  /**
   * The RingCentral account phone number or email used to login.
   * Format: +1XXXXXXXXXX  or  user@company.com
   */
  username: 'YOUR_RC_USERNAME_OR_PHONE',  // ← replace this

  /**
   * Extension number. Leave as empty string '' to use the main extension.
   */
  extension: '',

  /**
   * Account password.
   */
  password: 'YOUR_RC_PASSWORD',           // ← replace this

  /**
   * Sandbox vs Production
   * Sandbox:    'https://platform.devtest.ringcentral.com'
   * Production: 'https://platform.ringcentral.com'
   */
  environment: 'production', // 'sandbox' | 'production'
});
