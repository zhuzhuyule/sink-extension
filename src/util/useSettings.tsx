import { useEffect, useState } from 'preact/hooks';
import { useAppState } from '@src/state/store';

export const useSettings = () => {
  const { activeInstance, saveInstance } = useAppState();
  const [instanceUrl, setInstanceUrl] = useState(activeInstance?.url || '');
  const [password, setPassword] = useState(activeInstance?.token || '');

  useEffect(() => {
    setInstanceUrl(activeInstance?.url || '');
    setPassword(activeInstance?.token || '');
  }, [activeInstance?.id, activeInstance?.url, activeInstance?.token]);

  return {
    instanceUrl,
    setInstanceUrl,
    password,
    setPassword,
    updateStorage: async () => {
      if (!instanceUrl || !password) return;
      await saveInstance({
        id: activeInstance?.id,
        name: activeInstance?.name || '',
        url: instanceUrl,
        token: password,
      });
    },
  };
};
