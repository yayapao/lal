package automation

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"lal/internal/launcher"
)

type directoryInput struct {
	Directory string `json:"directory" jsonschema:"Absolute local project directory or a path starting with ~/"`
}

type createInput struct {
	directoryInput
	Module   string         `json:"module,omitempty" jsonschema:"service or game. Defaults to game for native Godot or Unity projects and service otherwise"`
	Settings *projectFields `json:"settings,omitempty" jsonschema:"Overrides for detected values. Omitted fields use the detected configuration"`
}

type projectID struct {
	ID string `json:"id" jsonschema:"Saved project ID from lal_list_projects"`
}

type updateInput struct {
	projectID
	Directory string        `json:"directory,omitempty" jsonschema:"New absolute local project directory or path starting with ~/. Omit to keep the current directory"`
	Settings  projectFields `json:"settings" jsonschema:"Only the supplied fields change. Arrays replace the current arrays"`
}

type projectFields struct {
	Name              *string                  `json:"name,omitempty"`
	Category          *string                  `json:"category,omitempty" jsonschema:"standalone or monorepo for service projects"`
	Workspace         *string                  `json:"workspace,omitempty" jsonschema:"Workspace name, or empty to unassign"`
	Command           *string                  `json:"command,omitempty" jsonschema:"Startup command, or Debug startup command for a game"`
	URL               *string                  `json:"url,omitempty" jsonschema:"HTTP(S) access URL, or empty to clear"`
	CleanCommand      *string                  `json:"cleanCommand,omitempty" jsonschema:"Cache cleanup command. An empty string resets it to the LAL default"`
	CleanPaths        *[]string                `json:"cleanPaths,omitempty" jsonschema:"Relative cache paths inside the project. These paths are removed without a shell"`
	CleanTargets      *[]string                `json:"cleanTargets,omitempty" jsonschema:"Monorepo process IDs to stop and restart during cleanup. Omit for all active processes"`
	LaunchTargets     *[]launcher.LaunchTarget `json:"launchTargets,omitempty" jsonschema:"Full Monorepo process list. Pass [] to clear"`
	ReleaseCommand    *string                  `json:"releaseCommand,omitempty"`
	LaunchMode        *string                  `json:"launchMode,omitempty" jsonschema:"debug or release for a game"`
	BuildCommand      *string                  `json:"buildCommand,omitempty"`
	BuildBeforeLaunch *bool                    `json:"buildBeforeLaunch,omitempty"`
	BuildProfiles     *[]launcher.BuildProfile `json:"buildProfiles,omitempty" jsonschema:"Full game build profile list. Pass [] to clear"`
	BuildMatrix       *launcher.BuildMatrix    `json:"buildMatrix,omitempty" jsonschema:"Full game build matrix with four option groups"`
	ClearBuildMatrix  bool                     `json:"clearBuildMatrix,omitempty" jsonschema:"Set to true to clear the build matrix"`
}

func assign[T any](dst *T, src *T) {
	if src != nil {
		*dst = *src
	}
}

func (p projectFields) apply(input *launcher.ServiceInput) error {
	if p.BuildMatrix != nil && p.ClearBuildMatrix {
		return fmt.Errorf("provide either buildMatrix or clearBuildMatrix")
	}
	if p.Category != nil && *p.Category != "standalone" && *p.Category != "monorepo" {
		return fmt.Errorf("category must be standalone or monorepo")
	}
	assign(&input.Name, p.Name)
	assign(&input.Category, p.Category)
	assign(&input.Workspace, p.Workspace)
	assign(&input.Command, p.Command)
	assign(&input.URL, p.URL)
	assign(&input.CleanCommand, p.CleanCommand)
	assign(&input.CleanPaths, p.CleanPaths)
	assign(&input.CleanTargets, p.CleanTargets)
	assign(&input.LaunchTargets, p.LaunchTargets)
	assign(&input.ReleaseCommand, p.ReleaseCommand)
	assign(&input.LaunchMode, p.LaunchMode)
	assign(&input.BuildCommand, p.BuildCommand)
	assign(&input.BuildBeforeLaunch, p.BuildBeforeLaunch)
	assign(&input.BuildProfiles, p.BuildProfiles)
	if p.ClearBuildMatrix || p.BuildMatrix != nil {
		input.BuildMatrix = p.BuildMatrix
	}
	return nil
}

func absoluteProjectDirectory(path string) (string, error) {
	path = strings.TrimSpace(path)
	if path == "~" || strings.HasPrefix(path, "~/") {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", err
		}
		path = filepath.Join(home, strings.TrimPrefix(path[1:], "/"))
	}
	if !filepath.IsAbs(path) {
		return "", fmt.Errorf("directory must be an absolute path or start with ~/")
	}
	return filepath.Clean(path), nil
}

func detectProject(app *launcher.App, input directoryInput) (launcher.ProjectDetection, error) {
	dir, err := absoluteProjectDirectory(input.Directory)
	if err != nil {
		return launcher.ProjectDetection{}, err
	}
	return app.DetectProject(dir)
}

type createResult struct {
	Project  launcher.Service `json:"project"`
	Warnings []string         `json:"warnings,omitempty"`
}

func createProject(app *launcher.App, args createInput) (createResult, error) {
	found, err := detectProject(app, args.directoryInput)
	if err != nil {
		return createResult{}, err
	}
	module := args.Module
	if module == "" {
		module = "service"
		if found.ProjectType == "godot" || found.ProjectType == "unity" {
			module = "game"
		}
	}
	input := launcher.ServiceInput{
		Name: found.Name, Module: module, Directory: found.Directory, Workspace: found.Workspace,
		Command: found.Command, URL: found.URL, CleanCommand: found.CleanCommand,
		CleanPaths: found.CleanPaths, CleanTargets: found.CleanTargets,
	}
	switch module {
	case "service":
		input.Category, input.LaunchTargets = found.Category, found.LaunchTargets
	case "game":
		input.ReleaseCommand, input.BuildCommand = found.ReleaseCommand, found.BuildCommand
		input.BuildBeforeLaunch, input.BuildProfiles, input.BuildMatrix = found.BuildBeforeLaunch, found.BuildProfiles, found.BuildMatrix
	default:
		return createResult{}, fmt.Errorf("module must be service or game")
	}
	if args.Settings != nil {
		if err := args.Settings.apply(&input); err != nil {
			return createResult{}, err
		}
	}
	if module == "game" && (args.Settings == nil || args.Settings.LaunchMode == nil) {
		input.LaunchMode = "debug"
		if strings.TrimSpace(input.ReleaseCommand) != "" {
			input.LaunchMode = "release"
		}
	}
	project, err := app.CreateService(input)
	return createResult{Project: project.Service, Warnings: found.Warnings}, err
}

func updateProject(app *launcher.App, args updateInput) (launcher.Service, error) {
	var directory string
	if args.Directory != "" {
		var err error
		directory, err = absoluteProjectDirectory(args.Directory)
		if err != nil {
			return launcher.Service{}, err
		}
		if info, err := os.Stat(directory); err != nil || !info.IsDir() {
			return launcher.Service{}, fmt.Errorf("project directory does not exist: %s", directory)
		}
	}
	return launcher.PatchProject(app, args.ID, func(input *launcher.ServiceInput) error {
		if directory != "" {
			input.Directory = directory
		}
		return args.Settings.apply(input)
	})
}
