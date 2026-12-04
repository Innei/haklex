import 'modern-normalize/modern-normalize.css';
import './lexical/style';
import './styles/base.css';
import './styles/shell.css';
import './styles/palette.css';
import './styles/doc.css';
import './styles/sketch.css';
import './styles/workbench.css';
import './styles/catalog.css';
import './styles/tokens.css';
import './styles/component-sketch.css';
import './demo.css';

import { createBrowserRouter, Navigate } from 'react-router-dom';

import { Layout } from './Layout';
import { AgentPage } from './pages/AgentPage';
import { ChartKindPage } from './pages/charts/ChartKindPage';
import { ChartsOverview } from './pages/charts/ChartsOverview';
import { CommentsPage } from './pages/CommentsPage';
import { ComponentPage } from './pages/components/ComponentPage';
import { ComponentsOverview } from './pages/components/ComponentsOverview';
import { EditorPage } from './pages/EditorPage';
import { ExtensionPage } from './pages/extensions/ExtensionPage';
import { ExtensionsOverview } from './pages/extensions/ExtensionsOverview';
import { HostilePage } from './pages/HostilePage';
import { NodesOverview } from './pages/nodes/NodesOverview';
import { NodeTypePage } from './pages/nodes/NodeTypePage';
import { PresetsPage } from './pages/PresetsPage';
import { TokensPage } from './pages/tokens/TokensPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Navigate replace to="/editor" /> },
      { path: '/editor', element: <EditorPage /> },
      { path: '/presets', element: <PresetsPage /> },
      { path: '/comments', element: <CommentsPage /> },
      { path: '/nodes', element: <NodesOverview /> },
      { path: '/nodes/:type', element: <NodeTypePage /> },
      { path: '/extensions', element: <ExtensionsOverview /> },
      { path: '/extensions/:id', element: <ExtensionPage /> },
      { path: '/charts', element: <ChartsOverview /> },
      { path: '/charts/:kind', element: <ChartKindPage /> },
      { path: '/tokens', element: <TokensPage /> },
      { path: '/ui', element: <ComponentsOverview key="ui" kind="ui" /> },
      { path: '/ui/:id', element: <ComponentPage key="ui" kind="ui" /> },
      { path: '/chrome', element: <ComponentsOverview key="chrome" kind="chrome" /> },
      { path: '/chrome/:id', element: <ComponentPage key="chrome" kind="chrome" /> },
      { path: '/ai', element: <AgentPage /> },
      { path: '/hostile', element: <HostilePage /> },
      { path: '*', element: <Navigate replace to="/editor" /> },
    ],
  },
]);
