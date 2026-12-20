package ratings

import (
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"
)

// The media-ratings spec requires that MDBList is called only while serving a
// ratings request: never during `stalkeer process`, enrichment or metadata
// backfill. Those paths live in internal/processor and cmd/, so this test
// asserts that no package other than the API layer can reach the MDBList
// client or the ratings service.
func TestOnlyTheAPILayerImportsMDBListAndRatings(t *testing.T) {
	const module = "github.com/glefebvre/stalkeer/"
	forbidden := []string{module + "internal/external/mdblist", module + "internal/ratings"}
	// Packages allowed to import them: the API layer, and the packages
	// themselves (and their tests).
	allowedDirs := map[string]bool{
		"internal/api":              true,
		"internal/ratings":          true,
		"internal/external/mdblist": true,
	}

	root := filepath.Join("..", "..")
	fset := token.NewFileSet()
	checked := 0

	for _, top := range []string{"internal", "cmd"} {
		err := filepath.WalkDir(filepath.Join(root, top), func(path string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() || !strings.HasSuffix(path, ".go") {
				return err
			}
			rel, _ := filepath.Rel(root, filepath.Dir(path))
			rel = filepath.ToSlash(rel)
			if allowedDirs[rel] {
				return nil
			}
			f, err := parser.ParseFile(fset, path, nil, parser.ImportsOnly)
			if err != nil {
				return err
			}
			checked++
			for _, imp := range f.Imports {
				p := strings.Trim(imp.Path.Value, `"`)
				for _, bad := range forbidden {
					if p == bad {
						t.Errorf("%s imports %s: MDBList may only be reached from the ratings endpoint", filepath.ToSlash(path), p)
					}
				}
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}

	if checked < 50 {
		t.Fatalf("only %d files inspected; the walk is probably misconfigured", checked)
	}
}
