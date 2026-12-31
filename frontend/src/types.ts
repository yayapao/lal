import * as main from '../wailsjs/lal/internal/launcher/models';

export type ServiceView = main.ServiceView;
export type LaunchTarget = main.LaunchTarget;
export type BuildProfile = main.BuildProfile;
export type BuildMatrix = main.BuildMatrix;
export type BuildOption = main.BuildOption;
export type BuildSelection = main.BuildSelection;
export type BuildRequest = string | BuildSelection;
export type LogEntry = main.LogEntry;
export type ResourceUsage = main.ResourceUsage;
export type GitStatus = main.GitStatus;
export type GitDetails = main.GitDetails;
export type NetworkInterface = main.NetworkInterface;
export type NetworkSnapshot = main.NetworkSnapshot;
export type ServiceCategory = 'standalone' | 'monorepo';
export type AppModule = 'service' | 'game';
export type RightView = 'logs' | 'git' | 'network';
export type BatchBusyState = 'all-start' | 'all-stop' | 'selected-start' | 'selected-stop' | null;
export type DialogState = {mode: 'create'; module: AppModule} | {mode: 'edit'; service: ServiceView};
export type ServiceForm = {category?: ServiceCategory;launchTargets?: LaunchTarget[];name: string; workspace: string; directory: string; command: string; releaseCommand?: string; buildCommand?: string; buildProfiles?: BuildProfile[]; buildMatrix?: BuildMatrix | null; buildBeforeLaunch?: boolean; launchMode?: string; url: string; cleanCommand: string; cleanPaths?: string[]; cleanTargets?: string[]};
export type ToastState = {kind: 'success' | 'error'; message: string};
export type MenuState = {service: ServiceView; left: number; top: number};
export type OperationIssue = {title: string; message: string; actionLabel?: string; onAction?: () => Promise<void>};
export type WorkspaceGroup = {name: string; services: ServiceView[]};
export type WorkspaceDraft = {workspaces: string[]; assignments: Record<string, string>};

export const defaultCleanCommand = 'rm -rf .next/cache';
export const ungroupedWorkspace = '未分组';
export const emptyForm: ServiceForm = {name: '', workspace: '', directory: '', command: 'npm run dev', releaseCommand: '', buildCommand: '', buildBeforeLaunch: false, launchMode: 'debug', url: '', cleanCommand: defaultCleanCommand, cleanPaths: [], cleanTargets: []};
export const resourceHistoryLength = 60;

export function categoryOf(service: Pick<ServiceView, 'category' | 'launchTargets'>): ServiceCategory {
    return service.category === 'monorepo' || service.launchTargets?.length ? 'monorepo' : 'standalone';
}

export function moduleOf(service: ServiceView): AppModule {
    return service.module === 'game' ? 'game' : 'service';
}
