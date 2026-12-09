'use client';

import { useActionState } from 'react';
import Logo from '@/components/Logo';
import { login } from '../actions';

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: '' });
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <form action={action} className="glass-card w-full max-w-sm space-y-5 rounded-3xl p-8">
        <div className="space-y-2 text-center">
          <Logo size="lg" />
          <h1 className="pt-3 text-lg font-bold text-white">Newsroom sign in</h1>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium text-slate-300">Email</label>
          <input id="email" name="email" type="email" required autoComplete="username" className="input" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-sm font-medium text-slate-300">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
        </div>
        {state.error && <p role="alert" className="text-sm text-rose-400">{state.error}</p>}
        <button disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
