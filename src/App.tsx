import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ChefCardView } from './components/ChefCardView';
import { DiscoverView } from './components/DiscoverView';
import { PantryView } from './components/PantryView';
import { ProfileView } from './components/ProfileView';
import { TasteGuardProvider } from './store/TasteGuardContext';
import { NavTab } from './types/tasteguard';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('discover');
  const [navTick, setNavTick] = useState(0);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    setNavTick((t) => t + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <TasteGuardProvider>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-[60] shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <AppShell activeTab={activeTab} onTabChange={handleTabChange}>
        {activeTab === 'discover' && (
          <DiscoverView
            key={`discover-${navTick}`}
            onOpenChefCard={() => handleTabChange('chef-card')}
          />
        )}
        {activeTab === 'pantry' && <PantryView key={`pantry-${navTick}`} />}
        {activeTab === 'chef-card' && <ChefCardView key={`chef-card-${navTick}`} />}
        {activeTab === 'profile' && <ProfileView key={`profile-${navTick}`} />}
      </AppShell>
    </TasteGuardProvider>
  );
}
