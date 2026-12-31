import { useState } from 'react';
import { BenchmarkView } from './components/BenchmarkView';
import { CompilerLabView } from './components/CompilerLabView';
import { OverviewView } from './components/OverviewView';
import { RegistryView } from './components/RegistryView';
import { type ActiveTab, TopNav } from './components/TopNav';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lab');

  const handleOpenDownload = () => {
    setActiveTab('overview');
    window.setTimeout(() => {
      const target = document.getElementById('download-releases');
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenDownload={handleOpenDownload}
      />

      <main className="flex-1">
        {activeTab === 'lab' && <CompilerLabView />}
        {activeTab === 'registry' && <RegistryView />}
        {activeTab === 'benchmark' && <BenchmarkView />}
        {activeTab === 'overview' && <OverviewView onNavigate={setActiveTab} />}
      </main>

      <footer className="mt-16 border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-1.5 px-5 py-6 text-xs text-dim sm:flex-row sm:items-center sm:justify-between">
          <span className="font-medium tracking-wide text-muted">
            HYPERION v1.0 · Small-Model Tool Compiler
          </span>
          <span className="font-mono text-[11px]">
            Live ~tokens = Math.ceil(minified / 4) · Local Ollama metrics null until run
          </span>
        </div>
      </footer>
    </div>
  );
}
