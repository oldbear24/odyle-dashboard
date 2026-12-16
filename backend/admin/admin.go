// Package admin holds the Odyle page of the PocketBase superuser dashboard, a
// PocketBase UI extension. The files are browser code: PocketBase concatenates
// main.js into /_/extensions.js and serves the others under /_/extensions/odyle/.
package admin

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"sync"
)

//go:embed *.js *.css
var Files embed.FS

// Version is the content hash of the pages (every file but main.js). PocketBase serves
// extension files with a 14-day browser cache, so main.js (fetched on every load) imports
// odyle.js under this hash, odyle.js loads the other files under the same one, and a
// deploy reaches open dashboards at once.
var Version = sync.OnceValue(func() string {
	entries, _ := Files.ReadDir(".")
	sum := sha256.New()
	for _, entry := range entries {
		if entry.Name() == "main.js" {
			continue
		}
		file, _ := Files.ReadFile(entry.Name())
		sum.Write([]byte(entry.Name() + "\n"))
		sum.Write(file)
	}
	return hex.EncodeToString(sum.Sum(nil))[:16]
})
