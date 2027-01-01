import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import './styles/base.css';
import './styles/panes.css';
import './styles/service-list.css';
import './styles/service-row.css';
import './styles/logs.css';
import './styles/resource-monitor.css';
import './styles/console.css';
import './styles/build-diagnostics.css';
import './styles/dialogs.css';
import './styles/overlays.css';
import './styles/git.css';
import './styles/network.css';
import './styles/compact.css';
import './styles/games.css';
import {groupLogEntries} from './LogLine';
import ContextMenu from './components/ContextMenu';
import {CacheDialog, DeleteDialog, IssueDialog} from './components/ConfirmDialogs';
import LogsPane from './components/LogsPane';
import GitPane from './components/GitPane';
import GamesPane from './components/GamesPane';
import ServiceDialog from './components/ServiceDialog';
import GlobalSearchPane from './components/GlobalSearchPane';
import ServicesPane from './components/ServicesPane';
import Toast from './components/Toast';
import Toolbar from './components/Toolbar';
import ServiceToolbar from './components/ServiceToolbar';
import NetworkPane from './components/NetworkPane';
import NetworkSummary from './components/NetworkSummary';
import WorkspaceManagerDialog from './components/WorkspaceManagerDialog';
import LLMSettings from './components/LLMSettings';
import {useResourceUsage} from './hooks/useResourceUsage';
import {useServiceActions} from './hooks/useServiceActions';
import {useServiceIcons} from './hooks/useServiceIcons';
import {useServiceState} from './hooks/useServiceState';
import {useGitStatuses} from './hooks/useGitStatuses';
import {useWorkspaceManager} from './hooks/useWorkspaceManager';
import {useNetworkInfo} from './hooks/useNetworkInfo';
import {categoryOf, moduleOf, ungroupedWorkspace} from './types';
import type {AppModule, ServiceCategory, BatchBusyState, DialogState, MenuState, OperationIssue, RightView, ServiceView, ToastState, WorkspaceGroup} from './types';
import {needsDefaultStart, isActive, isStoppable} from './utils';

type ServiceSelectionKey = 'game' | 'service:standalone' | 'service:monorepo';

function selectionKey(module: AppModule, view: ServiceCategory): ServiceSelectionKey {
    return module === 'game' ? 'game' : `service:${view}`;
}

import {useLibrary} from './hooks/useLibrary';
import './styles/workbench.css';

function App() {
    const library=useLibrary();
    const [jump,setJump]=useState({id:''});
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [activeModule, setActiveModule] = useState<AppModule>('service');
    const [serviceView, setServiceView] = useState<ServiceCategory>('standalone');
    const [query, setQuery] = useState('');
    const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
    const [batchBusy, setBatchBusy] = useState<BatchBusyState>(null);
    const [dialog, setDialog] = useState<DialogState | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ServiceView | null>(null);
    const [menu, setMenu] = useState<MenuState | null>(null);
    const [autoScroll, setAutoScroll] = useState(true);
    const [downloadingLogs, setDownloadingLogs] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [cacheTarget, setCacheTarget] = useState<ServiceView | null>(null);
    const [cacheBusyId, setCacheBusyId] = useState('');
    const [rightView, setRightView] = useState<RightView>('logs');
    const [logTarget, setLogTarget] = useState({serviceId: '', targetId: ''});
    const [operationIssue, setOperationIssue] = useState<OperationIssue | null>(null);
    const [scriptBusyId, setScriptBusyId] = useState('');
    const [toast, setToast] = useState<ToastState | null>(null);
    const [, setClock] = useState(0);
    const toastTimerRef = useRef<number | null>(null);
    const selectionsRef = useRef<Record<ServiceSelectionKey, string>>({game: '', 'service:standalone': '', 'service:monorepo': ''});

    const showToast = useCallback((message: string, kind: ToastState['kind'] = 'success') => {
        setToast({message, kind});
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    }, []);

    const {services, workspaces, selectedId, setSelectedId, checkedIds, setCheckedIds, logs, loading, refreshState, iconRefreshKey} = useServiceState(showToast);
    const workspaceManager = useWorkspaceManager(services, workspaces, refreshState, showToast);
    const {resourceUsage, resourceHistory} = useResourceUsage();
    const iconURLs = useServiceIcons(services, iconRefreshKey);
    const git = useGitStatuses(services, iconRefreshKey);
    const network = useNetworkInfo();
    const networkError = (message: string) => showToast(message, 'error');

    const activeServices = useMemo(() => services.filter(service => moduleOf(service) === activeModule && (activeModule === 'game' || categoryOf(service) === serviceView)), [activeModule, serviceView, services]);
    const selectedService = activeServices.find(service => service.id === selectedId) ?? null;
    const selectedTargetId = logTarget.serviceId === selectedId && selectedService?.targetViews?.some(target => target.id === logTarget.targetId)
        ? logTarget.targetId : '';
    const rememberSelection = (id: string, module = activeModule, view = serviceView) => {
        if (id) selectionsRef.current[selectionKey(module, view)] = id;
    };
    const rememberedSelection = (module: AppModule, view: ServiceCategory) => {
        const key = selectionKey(module, view);
        const candidates = services.filter(service => moduleOf(service) === module && (module === 'game' || categoryOf(service) === view));
        const remembered = selectionsRef.current[key];
        const selected = candidates.some(service => service.id === remembered) ? remembered : candidates[0]?.id ?? '';
        selectionsRef.current[key] = selected;
        return selected;
    };
    const selectService = (id: string, targetId = '', module = activeModule, view = serviceView) => {
        rememberSelection(id, module, view);
        setSelectedId(id); setRightView('logs'); setLogTarget({serviceId: id, targetId});
    };
    const selectedUsage = selectedService ? resourceUsage[selectedService.id] : undefined;
    const selectedResourceHistory = selectedService ? resourceHistory[selectedService.id] ?? [] : [];
    const logBlocks = useMemo(() => groupLogEntries(logs), [logs]);
    const runningCount = activeServices.filter(isActive).length;
    const filteredServices = activeModule==='service' && serviceView==='standalone'?activeServices.filter(library.matches):activeServices;
    const standaloneServices = services.filter(service => moduleOf(service) === 'service' && categoryOf(service) === 'standalone');
    const projects = services.filter(service => moduleOf(service) === 'service' && categoryOf(service) === 'monorepo');
    const changeServiceView = (next: ServiceCategory) => {
        rememberSelection(selectedId);
        setServiceView(next); setCheckedIds(new Set());
        setSelectedId(rememberedSelection('service', next));
    };
    const openSearchResult = (service: ServiceView, targetId = '') => {
        library.setFilter('全部');setJump({id:service.id});
        const module = moduleOf(service);
        const view = categoryOf(service);
        setActiveModule(module); setServiceView(view); setQuery(''); setCheckedIds(new Set());
        selectService(service.id, targetId, module, view);
    };
    const workspaceGroups = useMemo(() => {
        const groups = new Map<string, WorkspaceGroup>();
        for (const service of filteredServices) {
            const name = service.workspace || ungroupedWorkspace;
            const group = groups.get(name);
            if (group) group.services.push(service);
            else groups.set(name, {name, services: [service]});
        }
        return [...groups.values()].sort((a, b) => a.name === ungroupedWorkspace ? 1 : b.name === ungroupedWorkspace ? -1 : a.name.localeCompare(b.name, 'zh-CN'));
    }, [filteredServices]);
    const showWorkspaceGroups = workspaceGroups.length > 1 || workspaceGroups[0]?.name !== ungroupedWorkspace;
    const checkedServices = filteredServices.filter(service => checkedIds.has(service.id));
    const checkedStartableCount = checkedServices.filter(service => needsDefaultStart(service)).length;
    const checkedStoppableCount = checkedServices.filter(isStoppable).length;
    const visibleCheckedCount = filteredServices.filter(service => checkedIds.has(service.id)).length;
    const allVisibleChecked = filteredServices.length > 0 && visibleCheckedCount === filteredServices.length;
    const someVisibleChecked = visibleCheckedCount > 0 && !allVisibleChecked;

    const serviceActions = useServiceActions({
        onSelectService: selectService,
        selectedId, logs, checkedServices, filteredServices, batchServices: standaloneServices, allVisibleChecked, cacheTarget, deleteTarget,
        refreshState, showToast, setBusyIds, setBatchBusy, setOperationIssue, setMenu, setDialog, setDeleteTarget,
        setCacheTarget, setCacheBusyId, setScriptBusyId, setCheckedIds, setRefreshing, setDownloadingLogs,
    });
    const changeModule = (next: AppModule) => {
        rememberSelection(selectedId);
        setActiveModule(next); setQuery(''); setCheckedIds(new Set()); setRightView('logs'); setLogTarget({serviceId: '', targetId: ''});
        setSelectedId(rememberedSelection(next, serviceView));
    };

    useEffect(() => {
        if (loading) return;
        const selected = rememberedSelection(activeModule, serviceView);
        if (selected !== selectedId) setSelectedId(selected);
    }, [activeModule, activeServices, loading, selectedId, serviceView]);

    useEffect(() => {
        const timer = window.setInterval(() => setClock(value => value + 1), 1000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            setMenu(null); setDialog(null); setDeleteTarget(null); setCacheTarget(null); setOperationIssue(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    useEffect(() => () => {
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    }, []);

    return (
        <><div className="app-shell" inert={settingsOpen}>
            <Toolbar query={query} module={activeModule} onModuleChange={changeModule} onQueryChange={setQuery} onSettings={() => setSettingsOpen(true)} onAdd={() => setDialog({mode: 'create', module: activeModule})}/>

            <main className="workspace">
                <div className="library-pane">
                {query.trim() && <GlobalSearchPane query={query} services={services} loading={loading} iconURLs={iconURLs} onOpen={openSearchResult}/>}
                <div className="library-content" hidden={Boolean(query.trim())}>
                {activeModule === 'game' ? <GamesPane loading={loading} query={query} total={activeServices.length} games={filteredServices} selectedId={selectedId}
                    busyIds={busyIds} refreshing={refreshing} iconURLs={iconURLs} resourceUsage={resourceUsage}
                    lanIPv4={network.error ? '' : network.data?.interfaces.find(item => item.name === network.data?.primaryInterface)?.ipv4[0] ?? ''}
                    footer={<NetworkSummary network={network} active={rightView === 'network'} onDetails={() => setRightView('network')} onError={networkError}/>}
                    onAdd={() => setDialog({mode: 'create', module: 'game'})} onRefresh={() => void serviceActions.refreshAppState()}
                    onSelect={id => selectService(id, '', 'game', serviceView)} onToggle={game => void serviceActions.toggleService(game)}
                    onBuild={(game, profileID) => void serviceActions.buildGame(game, profileID)} onModeChange={(game, mode) => void serviceActions.changeGameMode(game, mode)}
                    onReveal={game => void serviceActions.revealService(game)}
                    onWebChanged={refreshState} onWebError={networkError}
                    onOpenURL={game => void serviceActions.openServiceURL(game)} onMenu={(event, game) => serviceActions.openMenu(event, game)}/>
                : <ServicesPane library={{...library,setFilter:f=>{library.setFilter(f);setCheckedIds(new Set())}}} jump={jump} groupRun={serviceActions.groupRun} allServices={standaloneServices} loading={loading} total={standaloneServices.length} projects={projects} view={serviceView} onViewChange={changeServiceView} monorepoCount={projects.length} selectedId={selectedId}
                    refreshing={refreshing} onRefresh={() => void serviceActions.refreshAppState()}
                    onDefaultsSaved={() => void refreshState()}
                    selectedTargetId={selectedTargetId} onSelectTarget={selectService}
                    toolbar={<ServiceToolbar total={activeServices.length} running={runningCount} external={activeServices.filter(service => service.port?.matchesProject && !service.port.previewOnly).length} refreshing={refreshing} batchBusy={batchBusy}
                        onRefresh={() => void serviceActions.refreshAppState()} onBatch={action => void serviceActions.runBatch(action)}/>}
                    footer={<NetworkSummary network={network} active={rightView === 'network'} onDetails={() => setRightView('network')} onError={networkError}/>}
                    filteredServices={filteredServices} workspaceGroups={workspaceGroups} showWorkspaceGroups={showWorkspaceGroups}
                    checkedIds={checkedIds} checkedStartableCount={checkedStartableCount} checkedStoppableCount={checkedStoppableCount}
                    allVisibleChecked={allVisibleChecked} someVisibleChecked={someVisibleChecked} batchBusy={batchBusy}
                    iconURLs={iconURLs} resourceUsage={resourceUsage} gitStatuses={git.statuses} busyIds={busyIds}
                    onToggleVisibleSelection={serviceActions.toggleVisibleSelection}
                    onStartSelected={() => void serviceActions.runSelectedBatch('start')}
                    onStopSelected={() => void serviceActions.runSelectedBatch('stop')}
                    onClearSelection={() => setCheckedIds(new Set())}
                    onOpenWorkspaceManager={workspaceManager.open}
                    onAdd={() => setDialog({mode: 'create', module: 'service'})}
                    onSelectService={selectService}
                    onOpenGit={service => { selectService(service.id); setRightView('git'); }}
                    onToggleService={service => void serviceActions.toggleService(service)}
                    onCheckService={serviceActions.toggleChecked}
                    onOpenURL={service => void serviceActions.openServiceURL(service)}
                    onMenu={(event, service) => serviceActions.openMenu(event, service)}/>}
                </div></div>

                {rightView === 'network' ? <NetworkPane network={network} onBack={() => setRightView('logs')} onError={networkError}/>
                : rightView === 'git' && selectedService ? <GitPane key={`${selectedService.id}:${selectedService.directory}`} service={selectedService}
                    refreshKey={iconRefreshKey} onStatus={git.update} onBack={() => setRightView('logs')}/>
                    : <LogsPane service={selectedService} logs={logs} logBlocks={logBlocks} autoScroll={autoScroll}
                    selectedTargetId={selectedTargetId} onSelectTarget={targetId => selectService(selectedId, targetId)}
                    gitStatus={selectedService ? git.statuses[selectedService.id] : undefined} onOpenGit={() => setRightView('git')}
                    onToggleAutoScroll={() => setAutoScroll(value => !value)}
                    downloadingLogs={downloadingLogs} onDownloadLogs={() => void serviceActions.downloadSelectedLogs()}
                    onClearLogs={() => void serviceActions.clearSelectedLogs()}
                    scriptBusy={scriptBusyId === selectedService?.id}
                    onRunScript={(service, scriptName) => void serviceActions.runPackageScript(service, scriptName)}
                    onStopScript={service => void serviceActions.stopPackageScript(service)}
                    usage={selectedUsage} history={selectedResourceHistory} iconURL={selectedService ? iconURLs[selectedService.id] : undefined}
                    onOpenURL={service => void serviceActions.openServiceURL(service)} module={activeModule}/>}
            </main>

            {menu && <ContextMenu menu={menu} cacheBusy={cacheBusyId !== ''} onClose={() => setMenu(null)}
                onEdit={service => { setDialog({mode: 'edit', service}); setMenu(null); }}
                onRestart={service => void serviceActions.restartService(service)}
                onCache={service => { setCacheTarget(service); setMenu(null); }}
                onReveal={service => void serviceActions.revealService(service)}
                onRemove={service => { setDeleteTarget(service); setMenu(null); }}/>}

            {dialog && (
                <ServiceDialog state={dialog} services={services} workspaces={workspaces} onClose={() => setDialog(null)} onSaved={async service => {
                    setDialog(null); setActiveModule(moduleOf(service)); setServiceView(categoryOf(service)); selectService(service.id, '', moduleOf(service), categoryOf(service));
                    showToast(dialog.mode === 'create' ? `${service.name} 已添加` : `${service.name} 已更新`);
                    await refreshState();
                }}/>
            )}

            {deleteTarget && <DeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={() => void serviceActions.confirmDelete()}/>}
            {cacheTarget && <CacheDialog target={cacheTarget} busy={cacheBusyId !== ''} onClose={() => setCacheTarget(null)} onConfirm={() => void serviceActions.confirmClearNextCache()}/>}
            {operationIssue && <IssueDialog issue={operationIssue} onClose={() => setOperationIssue(null)}/>}
            {workspaceManager.draft && <WorkspaceManagerDialog services={services} draft={workspaceManager.draft} saving={workspaceManager.saving} error={workspaceManager.error}
                onChange={workspaceManager.setDraft} onClose={workspaceManager.close} onSave={() => void workspaceManager.save()}/>}
            {toast && <Toast toast={toast}/>}
        </div>
        {settingsOpen && <LLMSettings onClose={() => setSettingsOpen(false)}/>}</>
    );
}

export default App;
