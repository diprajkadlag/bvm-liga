import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from 'react';
import {
  isCaptainSessionUnlocked,
  setCaptainSessionUnlocked,
  verifyCaptainPin,
} from '../services/auth/pinAuth';
import { useLeagueData } from './LeagueDataContext';

interface CaptainAuthContextValue {
  isUnlocked: boolean;
  isPinModalOpen: boolean;
  openPinModal: (teamId?: string) => void;
  closePinModal: () => void;
  unlockWithPin: (pin: string) => Promise<boolean>;
  lock: () => void;
}

const CaptainAuthContext = createContext<CaptainAuthContextValue | null>(null);

export function CaptainAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { clubConfig } = useLeagueData();
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() =>
    isCaptainSessionUnlocked(),
  );
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [targetTeamId, setTargetTeamId] = useState<string | undefined>(
    undefined,
  );

  const openPinModal = useCallback((teamId?: string) => {
    setTargetTeamId(teamId);
    setIsPinModalOpen(true);
  }, []);

  const closePinModal = useCallback(() => {
    setIsPinModalOpen(false);
  }, []);

  const unlockWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!clubConfig) return false;
      const valid = await verifyCaptainPin(pin, clubConfig, targetTeamId);
      if (valid) {
        setCaptainSessionUnlocked(true);
        setIsUnlocked(true);
        setIsPinModalOpen(false);
      }
      return valid;
    },
    [clubConfig, targetTeamId],
  );

  const lock = useCallback(() => {
    setCaptainSessionUnlocked(false);
    setIsUnlocked(false);
  }, []);

  return (
    <CaptainAuthContext.Provider
      value={{
        isUnlocked,
        isPinModalOpen,
        openPinModal,
        closePinModal,
        unlockWithPin,
        lock,
      }}
    >
      {children}
    </CaptainAuthContext.Provider>
  );
}

export function useCaptainAuth(): CaptainAuthContextValue {
  const ctx = useContext(CaptainAuthContext);
  if (!ctx) {
    throw new Error('useCaptainAuth must be used within CaptainAuthProvider');
  }
  return ctx;
}
