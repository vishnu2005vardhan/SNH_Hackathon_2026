import { useEffect } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import { useStore, api } from './lib/store.js';
import TopBar from './components/TopBar.jsx';
import Hero from './components/Hero.jsx';
import CommandBar from './components/CommandBar.jsx';
import HostApp from './components/HostApp.jsx';
import MissionPanel from './components/MissionPanel.jsx';
import IntentXRay from './components/IntentXRay.jsx';
import { GhostCursor, ApprovalModal, Toasts } from './components/Overlays.jsx';
import { ParticleField, FXCanvas, Spotlight, Warp, Telemetry } from './components/FX.jsx';

export default function App() {
  const { hero, loadData, loadAudit, loadSkills, set } = useStore();

  useEffect(() => {
    loadData(); loadAudit(); loadSkills();
    api.get('/api/catalog').then((c) => set({ catalog: c }));
    api.get('/api/health').then((h) => set({ health: h }));
    window.speechSynthesis?.getVoices();
  }, []);

  return (
    <LayoutGroup>
      <div className="aurora"><span /></div>
      <ParticleField />
      <div className="gridlines" />
      <div className="relative z-10 flex h-full flex-col">
        <TopBar />
        <div className="flex justify-center px-5 pt-4">
          {!hero && <CommandBar />}
        </div>
        <motion.div
          className="grid min-h-0 flex-1 grid-cols-[1fr_440px] gap-4 p-5 pt-4"
          style={{ transformPerspective: 1600 }}
          initial={false}
          animate={hero ? { rotateX: 14, y: 60, scale: 0.94, opacity: 0.5 } : { rotateX: 0, y: 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 70, damping: 16 }}
        >
          <HostApp />
          <MissionPanel />
        </motion.div>
        <Telemetry />
      </div>
      <AnimatePresence>{hero && <Hero />}</AnimatePresence>
      <IntentXRay />
      <Spotlight />
      <FXCanvas />
      <GhostCursor />
      <ApprovalModal />
      <Warp />
      <Toasts />
    </LayoutGroup>
  );
}
