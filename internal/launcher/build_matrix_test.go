package launcher

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"
)

func matrixFixture() *BuildMatrix {
	return &BuildMatrix{Command: "python3 build.py --archive", OutputRoot: "dist/{distribution}/{advertising}",
		Systems:       []BuildOption{{ID: "macos", Name: "Mac", Args: []string{"--platform", "macos"}}, {ID: "web", Name: "Web", Args: []string{"--platform", "web"}}},
		Distributions: []BuildOption{{ID: "standalone", Name: "通用", Args: []string{"--distribution", "standalone"}}, {ID: "taptap", Name: "TapTap", Args: []string{"--distribution", "taptap"}}},
		Languages:     []BuildOption{{ID: "zh", Name: "中文", Args: []string{"--lang", "zh"}}, {ID: "en", Name: "English", Args: []string{"--lang", "en"}}},
		Advertising:   []BuildOption{{ID: "none", Name: "无广告", Args: []string{"--ads-provider", "none"}}, {ID: "taptap", Name: "TapTap 广告", Args: []string{"--ads-provider", "taptap"}, Systems: []string{"web"}}},
	}
}

func TestBuildMatrixComposesIndependentChoices(t *testing.T) {
	service := Service{Module: moduleGame, BuildMatrix: matrixFixture()}
	for _, distribution := range []string{"standalone", "taptap"} {
		for _, ads := range []string{"none", "taptap"} {
			selection := BuildSelection{System: "web", Distribution: distribution, Language: "en", Advertising: ads}
			preview, err := composeGameBuild(service, selection)
			expected := "python3 build.py --archive --platform web --distribution " + distribution + " --lang en --ads-provider " + ads + " --output-root dist/" + distribution + "/" + ads
			if err != nil || preview.Command != expected {
				t.Fatalf("%#v: %#v %v", selection, preview, err)
			}
		}
	}
	if _, err := composeGameBuild(service, BuildSelection{"macos", "taptap", "zh", "taptap"}); err == nil {
		t.Fatal("native ads accepted")
	}
	if _, err := composeGameBuild(service, BuildSelection{"web; touch injected", "taptap", "zh", "none"}); err == nil {
		t.Fatal("unknown selection accepted")
	}
	service.BuildMatrix.OutputRoot = "dist/$(touch injected) 'quoted'/{system}"
	service.BuildMatrix.Advertising[0].Args = []string{"--label", "x; $(touch injected) ' \n value"}
	preview, err := composeGameBuild(service, BuildSelection{"web", "taptap", "zh", "none"})
	if err != nil {
		t.Fatal(err)
	}
	preview.Command = strings.Replace(preview.Command, "python3 build.py --archive", "printf '%s\\n'", 1)
	cmd := exec.Command("/bin/zsh", "-c", preview.Command)
	cmd.Dir = t.TempDir()
	output, err := cmd.Output()
	if err != nil || !strings.Contains(string(output), service.BuildMatrix.Advertising[0].Args[1]) {
		t.Fatalf("quoting: %s %v", output, err)
	}
	if _, err := os.Stat(filepath.Join(cmd.Dir, "injected")); !os.IsNotExist(err) {
		t.Fatal("argument executed shell code")
	}
}

func TestBuildMatrixPreviewAndExecutionUseSameCommand(t *testing.T) {
	app := testApp(t)
	matrix := matrixFixture()
	matrix.Command = "printf '%s\\n'"
	game, err := app.CreateService(ServiceInput{Name: "Matrix", Module: moduleGame, Directory: t.TempDir(), Command: "echo DEBUG",
		BuildCommand: "echo DEFAULT", ReleaseCommand: "echo RELEASE", BuildMatrix: matrix})
	if err != nil {
		t.Fatal(err)
	}
	selection := BuildSelection{"web", "taptap", "en", "none"}
	preview, err := app.PreviewGameBuild(game.ID, selection)
	if err != nil {
		t.Fatal(err)
	}
	if err := app.BuildGameSelection(game.ID, selection); err != nil {
		t.Fatal(err)
	}
	waitFor(t, time.Second, func() bool { return serviceState(t, app, game.ID).Status == "built" })
	logs := app.GetLogs(game.ID)
	if !logContains(logs, preview.Command) || logContains(logs, "DEBUG") || logContains(logs, "RELEASE") || logContains(logs, "DEFAULT") {
		t.Fatalf("unexpected logs: %#v", logs)
	}
	reloaded := newAppWithConfigPath(app.configPath)
	if !reflect.DeepEqual(serviceState(t, reloaded, game.ID).BuildMatrix, matrix) {
		t.Fatal("matrix not persisted")
	}
}

func TestBuildMatrixDetectionAndMigration(t *testing.T) {
	directory := t.TempDir()
	matrix := matrixFixture()
	manifest, _ := json.Marshal(lalProjectManifest{BuildMatrix: matrix})
	if err := os.WriteFile(filepath.Join(directory, lalManifestFilename), manifest, 0600); err != nil {
		t.Fatal(err)
	}
	configPath := filepath.Join(t.TempDir(), "config.json")
	config, _ := json.Marshal(configFile{Version: 11, Services: []Service{{ID: "game", Module: moduleGame, Name: "Game", Directory: directory, Command: "debug",
		BuildCommand: "saved-build", ReleaseCommand: "saved-release", BuildProfiles: []BuildProfile{{ID: "old", Name: "Old", Command: "old-build"}}}}})
	if err := os.WriteFile(configPath, config, 0600); err != nil {
		t.Fatal(err)
	}
	app := newAppWithConfigPath(configPath)
	if app.configWarn != "" {
		t.Fatal(app.configWarn)
	}
	game := serviceState(t, app, "game")
	if !reflect.DeepEqual(game.BuildMatrix, matrix) || len(game.BuildProfiles) != 0 || game.BuildCommand != "saved-build" || game.ReleaseCommand != "saved-release" {
		t.Fatalf("migration: %#v", game)
	}
	detected, err := app.DetectProject(directory)
	if err != nil || !reflect.DeepEqual(detected.BuildMatrix, matrix) {
		t.Fatalf("detection: %#v %v", detected, err)
	}
	if _, err := app.UpdateService("game", ServiceInput{Name: "Game", Module: moduleGame, Directory: directory, Command: "debug"}); err != nil {
		t.Fatal(err)
	}
	if serviceState(t, newAppWithConfigPath(configPath), "game").BuildMatrix != nil {
		t.Fatal("reimported removed matrix")
	}
	for _, change := range []func(*BuildMatrix){
		func(m *BuildMatrix) { m.Systems = nil },
		func(m *BuildMatrix) { m.Advertising[1].Systems = []string{"missing"} },
		func(m *BuildMatrix) { m.Languages[1].ID = "zh" },
		func(m *BuildMatrix) { m.OutputRoot = "dist/{unknown}" },
		func(m *BuildMatrix) { m.Command = " " },
	} {
		invalid := matrixFixture()
		change(invalid)
		if validateBuildMatrix(invalid) == nil {
			t.Fatal("invalid matrix accepted")
		}
	}
}
