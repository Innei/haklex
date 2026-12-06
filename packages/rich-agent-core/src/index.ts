export type { AgentExecutorConfig, AgentExecutorResult } from './agent-executor';
export { createAgentExecutor } from './agent-executor';
export type { AgentExecutorPlugin, AgentExecutorPluginContext } from './agent-plugins';
export { documentToolsPlugin } from './agent-plugins';
export { applyOpsToSnapshot } from './apply-ops';
export {
  acceptAllDiffs,
  acceptDiff,
  createDiffEngine,
  rejectAllDiffs,
  rejectDiff,
} from './diff-engine';
export { buildDocumentContext } from './document-context';
export { createDocumentTools } from './document-tools';
export type { AgentStoreStatus, ToolCallGroupItem, ToolCallItemStatus } from './initialState';
export { createInitialAgentStoreState } from './initialState';
export type { LitexmlRegistryOptions, LitexmlRegistryProvider } from './litexml';
export {
  BaseEveryUserContentProvider,
  BaseFirstUserContentProvider,
  BaseFirstUserMessageProvider,
  BaseLastUserContentProvider,
  BaseMessageEngineProcessor,
  BaseSystemMessageProvider,
  BaseSystemRoleProvider,
  BaseSystemRootProvider,
  MessagesEngine,
} from './messages-engine';
export type {
  AgentToolConfig,
  AgentToolResult,
  CapturedSelection,
  CapturedTextSelection,
  ChatMessage,
  DocumentContextOptions,
  LLMChunk,
  LLMProvider,
  MessageEngine,
  MessageEngineContext,
  PageContentContext,
  PageContentMetadata,
  PageSelection,
  PreparedMessages,
  ToolCall,
  ToolError,
  ToolSchema,
} from './protocol';
export type { ProviderType, TransportAdapter } from './provider';
export { createDirectTransport, createProvider, createProxyTransport } from './provider';
export {
  acceptAndRebaseBatch,
  acceptBatch,
  appendReviewBatch,
  createReviewBatch,
  detectConflicts,
  reconcileReviewBatches,
  rejectBatch,
  resolveReviewEntry,
} from './review-engine';
export type {
  ReviewBatch,
  ReviewBatchStatus,
  ReviewEntry,
  ReviewEntryStatus,
  ReviewState,
} from './review-types';
export { agentStoreSelectors } from './selectors';
export type { EditorSnapshot } from './snapshot';
export { compareBlockContent, createSnapshot } from './snapshot';
export type { AgentStore, AgentStoreSlice, AgentStoreState, ChatBubble } from './store';
export { createAgentStore } from './store';
export {
  type AgentStoreActionImpl,
  type AgentStoreActions,
  createAgentStoreSlice,
} from './store-actions';
export type { StoreSetter } from './store-types';
export { flattenActions } from './store-utils';
export type {
  AgentContext,
  AgentOperation,
  DiffEntry,
  DiffState,
  NodePosition,
  SelectionSnapshot,
} from './types';
