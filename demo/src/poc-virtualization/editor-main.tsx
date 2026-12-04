import 'modern-normalize/modern-normalize.css';
import '@haklex/rich-editor/style.css';
import '@haklex/rich-renderer-image/style.css';
import '@haklex/rich-ext-dynamic/style.css';
import '../styles/base.css';
import '../styles/workbench.css';
import './style.css';
import './recycler.css';

import { createRoot } from 'react-dom/client';

import { EditorRecyclerPocApp } from './EditorRecyclerPocApp';

createRoot(document.getElementById('root')!).render(<EditorRecyclerPocApp />);
