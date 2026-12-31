package main

import (
	"context"
	"lal/internal/automation"
	"lal/internal/launcher"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// App is the desktop service. Process and project logic lives in launcher.
type App struct {
	*launcher.App
	desktop    launcher.Desktop
	endpoint   *automation.Endpoint
	stopBridge func()
}

func NewApp(endpoint *automation.Endpoint) *App {
	return &App{App: endpoint.OpenDesktopConfig(), endpoint: endpoint}
}

func (a *App) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	launcher.Startup(a.App, ctx, a.desktop)
	stop, err := a.endpoint.ServeDesktop(a.App)
	a.stopBridge = stop
	return err
}

func (a *App) ServiceShutdown() error {
	a.stopAutomation()
	launcher.Shutdown(a.App)
	return nil
}

func (a *App) stopAutomation() {
	if a.stopBridge != nil {
		a.stopBridge()
		a.stopBridge = nil
	}
}
