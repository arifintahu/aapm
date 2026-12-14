import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Hash } from 'viem';
import { useToast } from '@/components/ui/Toast';
import type { Call } from '@/lib/calls';
import { errorMessage } from '@/lib/errors';
import { sendCalls } from '@/lib/relay';
import { useSession } from './session';

export type RelayStep = 'idle' | 'signing' | 'relaying';

/** Signs and relays a batch from the smart account, then refreshes reads and toasts the outcome. */
export function useRelay() {
  const { signer, account } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [step, setStep] = useState<RelayStep>('idle');

  async function run(calls: Call[], success: string): Promise<Hash | undefined> {
    if (!signer || !account) return undefined;
    try {
      setStep('signing');
      const signed: typeof signer = {
        ...signer,
        signHash: async (hash) => {
          const sig = await signer.signHash(hash);
          setStep('relaying');
          return sig;
        },
      };
      const txHash = await sendCalls(signed, account, calls);
      await queryClient.invalidateQueries();
      toast.push({ tone: 'success', message: success, txHash });
      return txHash;
    } catch (err) {
      toast.push({ tone: 'error', message: errorMessage(err) });
      return undefined;
    } finally {
      setStep('idle');
    }
  }

  return { run, step, busy: step !== 'idle' };
}
