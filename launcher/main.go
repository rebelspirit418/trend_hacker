// TrendHacker.exe — открывает встроенную карту профессий в отдельном окне браузера.
package main

import (
	_ "embed"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
)

//go:embed app.html
var page []byte

func main() {
	dir := filepath.Join(os.TempDir(), "TrendHacker")
	_ = os.MkdirAll(dir, 0o755)
	f := filepath.Join(dir, "trend_hacker.html")
	if err := os.WriteFile(f, page, 0o644); err != nil {
		return
	}
	url := "file:///" + strings.ReplaceAll(f, "\\", "/")

	// 1) Отдельное окно без адресной строки: Edge или Chrome в режиме приложения.
	cands := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("LocalAppData"), `Google\Chrome\Application\chrome.exe`),
	}
	for _, c := range cands {
		if _, err := os.Stat(c); err == nil {
			cmd := exec.Command(c, "--app="+url, "--window-size=1440,900")
			if cmd.Start() == nil {
				return
			}
		}
	}
	// 2) Иначе — браузер по умолчанию.
	cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", f)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	_ = cmd.Start()
}
