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
// asserts which packages can reach the MDBList client and the ratings service:
//
//   - the MDBList client may be imported only by the API layer and by the
//     ratings package that wraps it;
//   - the ratings service may be imported by the API layer and, for the
//     TMDB-only score backfill at the end of `process`, by internal/processor.
//     The processor reaches only Service.BackfillTMDB, which never reads the
//     MDBList key nor builds an MDBList client (see TestBackfill_* and
//     TestRefreshTMDB_*); it still must not import the MDBList client itself.
func TestOnlyTheAPILayerImportsMDBListAndRatings(t *testing.T) {
	const module = "github.com/glefebvre/stalkeer/"
	// forbidden import path -> directories allowed to import it (a package's
	// own directory, and its tests, are always allowed).
	rules := map[string]map[string]bool{
		module + "internal/external/mdblist": {
			"internal/api":              true,
			"internal/ratings":          true,
			"internal/external/mdblist": true,
		},
		module + "internal/ratings": {
			"internal/api":       true,
			"internal/processor": true,
			"internal/ratings":   true,
		},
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
			f, err := parser.ParseFile(fset, path, nil, parser.ImportsOnly)
			if err != nil {
				return err
			}
			checked++
			for _, imp := range f.Imports {
				p := strings.Trim(imp.Path.Value, `"`)
				if allowed, restricted := rules[p]; restricted && !allowed[rel] {
					t.Errorf("%s imports %s: not allowed from %s (MDBList may only be reached from the ratings endpoint)", filepath.ToSlash(path), p, rel)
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
