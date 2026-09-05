import {
  getCurrentUser,
  googleSignInPath,
  googleSignOutPath,
  isGoogleAuthConfigured,
} from './auth';
import FocusApp from './focus-app';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getCurrentUser();

  return (
    <FocusApp
      initialUser={
        user
          ? {
              userId: user.userId,
              email: user.email,
              displayName: user.displayName,
            }
          : null
      }
      authConfigured={isGoogleAuthConfigured()}
      signInPath={googleSignInPath('/')}
      signOutPath={googleSignOutPath('/')}
    />
  );
}
