import 'modern-normalize/modern-normalize.css';
import '@haklex/rich-editor/style.css';
import '@haklex/rich-renderer-image/style.css';
import '../styles/base.css';
import '../styles/workbench.css';
import './style.css';

import { createRoot } from 'react-dom/client';

import { AgentStreamApp } from './AgentStreamApp';

createRoot(document.getElementById('root')!).render(<AgentStreamApp />);
