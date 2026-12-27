import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  WebAuthnError,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { request } from './store';

export function supportsPasskeys() {
  // A phone or security key can work even without a built-in authenticator.
  return (
    window.isSecureContext &&
    !/^(?:\d+\.){3}\d+$|^\[/.test(location.hostname) &&
    browserSupportsWebAuthn() &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials.get === 'function'
  );
}

function promptError(error: unknown): never {
  if (error instanceof WebAuthnError) {
    if (error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED')
      throw Error('A passkey from this device is already registered.');
    if (error.code === 'ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT')
      throw Error('Choose a passkey that supports a screen lock, fingerprint or face scan.');
    if (error.code === 'ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT')
      throw Error('This security key cannot store a passkey. Try another device.');
  }
  if (error instanceof Error && ['AbortError', 'NotAllowedError'].includes(error.name))
    throw Error('Passkey request cancelled or timed out.');
  throw Error('Could not use this passkey. Try another device or sign in with your password.');
}

export async function signInWithPasskey() {
  const optionsJSON = await request<PublicKeyCredentialRequestOptionsJSON>(
    'auth/passkey/generate-authenticate-options',
  );
  const { clientExtensionResults, ...response } = await startAuthentication({ optionsJSON }).catch(
    promptError,
  );
  await request('auth/passkey/verify-authentication', { response });
}

export async function registerPasskey(name: string) {
  const optionsJSON = await request<PublicKeyCredentialCreationOptionsJSON>(
    'auth/passkey/generate-register-options',
  );
  const { clientExtensionResults, ...response } = await startRegistration({ optionsJSON }).catch(promptError);
  await request('auth/passkey/verify-registration', { response, name });
}
