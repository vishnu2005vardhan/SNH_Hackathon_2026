import React from 'react';
import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import './index.css';
import App from './App.jsx';
import { connectPilot } from './lib/pilot.js';

connectPilot();
createRoot(document.getElementById('root')).render(<App />);
