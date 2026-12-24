package api

import (
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"slices"
	"sort"
	"strings"
	"time"
)

// genreSeparator joins the genre names in the stored text (tmdb.FormatGenres).
const genreSeparator = ", "

// nextGenre returns the first non-empty genre name of rest, trimmed, and what
// follows it. ok is false when no name is left. It does not allocate, which
// matters on the facet pass over every ranked title.
func nextGenre(rest string) (name, remaining string, ok bool) {
	for rest != "" {
		part, after, found := strings.Cut(rest, genreSeparator)
		rest = after
		if !found {
			rest = ""
		}
		if name = strings.TrimSpace(part); name != "" {
			return name, rest, true
		}
	}
	return "", "", false
}

// splitGenres returns the genre names of a stored genres value, trimmed and
// without empty names. A nil or blank value has no genre.
func splitGenres(stored *string) []string {
	if stored == nil {
		return nil
	}
	var names []string
	for rest, name, ok := *stored, "", true; ok; {
		if name, rest, ok = nextGenre(rest); ok {
			names = append(names, name)
		}
	}
	return names
}

// hasGenre reports whether the stored genres hold the genre called name. The
// comparison is on the whole name and ignores case, so "Fiction" never matches
// "Science Fiction". An empty name matches nothing.
func hasGenre(stored *string, name string) bool {
	name = strings.TrimSpace(name)
	if name == "" || stored == nil {
		return false
	}
	for rest, g, ok := *stored, "", true; ok; {
		if g, rest, ok = nextGenre(rest); ok && strings.EqualFold(g, name) {
			return true
		}
	}
	return false
}

// decadeOf returns the decade of a year (1994 gives 1990), or 0 when the year is
// unknown (zero or negative).
func decadeOf(year int) int {
	if year <= 0 {
		return 0
	}
	return year - year%10
}

// matchesGenres reports whether the title passes the genre filter: no genre is
// requested, or it has at least one of the requested ones.
func matchesGenres(stored *string, genres []string, vocabulary genreVocabulary) bool {
	return len(genres) == 0 || slices.ContainsFunc(genres, func(genre string) bool {
		return vocabulary.matches(stored, genre)
	})
}

// matchesDecades reports whether the title passes the decade filter: no decade
// is requested, or its year falls in one of the requested ones.
func matchesDecades(year int, decades []int) bool {
	return len(decades) == 0 || slices.Contains(decades, decadeOf(year))
}

// buildFacets lists the genres and decades of the given titles, each with the
// number of titles selecting it would bring: a genre counts the titles of the
// requested decades, and a decade those of the requested genres. A value none of
// them has stays listed with a count of 0, so the values on offer depend on the
// titles alone and never on the selection.
//
// Series genres that cover movie genres are listed under the latter. Genre names
// are counted once per title and compared without case, the first spelling met
// (the titles come in ranking order) being the display name. A title with no
// genre or no year adds nothing to the matching list. Both lists are empty, not
// nil, when there is nothing to list.
func buildFacets(titles []rankedTitle, f suggestionFilters, vocabulary genreVocabulary) SuggestionsFacets {
	type genreCount struct {
		name  string
		count int
	}
	genres := map[string]*genreCount{}
	// foldedName caches the lower-cased form of each spelling met, so a name is
	// folded once however many titles carry it.
	foldedName := map[string]string{}
	decades := map[int]int{}

	var seen [16]string // the genres of one title, to count each once
	seenN, inDecades := 0, 0
	add := func(name string) {
		key, known := foldedName[name]
		if !known {
			key = strings.ToLower(name)
			foldedName[name] = key
		}
		if slices.Contains(seen[:seenN], key) {
			return
		}
		if seenN < len(seen) {
			seen[seenN] = key
			seenN++
		}
		if g, ok := genres[key]; ok {
			g.count += inDecades
		} else {
			genres[key] = &genreCount{name: name, count: inDecades}
		}
	}

	for _, t := range titles {
		seenN, inDecades = 0, 0
		if matchesDecades(t.cand.Year, f.decades) {
			inDecades = 1
		}
		if t.cand.Genres != nil {
			for rest, name, ok := *t.cand.Genres, "", true; ok; {
				if name, rest, ok = nextGenre(rest); !ok {
					break
				}
				if covered := vocabulary.canonicalGenres(name); covered != nil {
					for _, c := range covered {
						add(c)
					}
					continue
				}
				add(name)
			}
		}
		if d := decadeOf(t.cand.Year); d != 0 {
			if matchesGenres(t.cand.Genres, f.genres, vocabulary) {
				decades[d]++
			} else {
				decades[d] += 0 // listed, though no title of it matches
			}
		}
	}

	out := SuggestionsFacets{Genres: make([]GenreFacet, 0, len(genres)), Decades: make([]DecadeFacet, 0, len(decades))}
	for _, g := range genres {
		out.Genres = append(out.Genres, GenreFacet{Name: g.name, Count: g.count})
	}
	sort.Slice(out.Genres, func(i, j int) bool {
		a, b := strings.ToLower(out.Genres[i].Name), strings.ToLower(out.Genres[j].Name)
		if a != b {
			return a < b
		}
		return out.Genres[i].Name < out.Genres[j].Name
	})
	for d, n := range decades {
		out.Decades = append(out.Decades, DecadeFacet{Decade: d, Count: n})
	}
	sort.Slice(out.Decades, func(i, j int) bool { return out.Decades[i].Decade > out.Decades[j].Decade })
	return out
}

// rotationWeek is the ISO 8601 year and week of t in UTC, for example
// "2026-W52". The discoveries rotation changes when it changes.
func rotationWeek(t time.Time) string {
	year, week := t.UTC().ISOWeek()
	return fmt.Sprintf("%04d-W%02d", year, week)
}

// rotationKey is the sort key of a title for a week: the first 8 bytes of
// sha256(week | media_type | tmdb_id) read as an unsigned 64-bit integer. It
// depends on the title alone, never on its position, so removing a title or
// letting another enter the window does not reorder the rest, and it is stable
// across Go versions and platforms.
func rotationKey(week, mediaType string, tmdbID int) uint64 {
	sum := sha256.Sum256([]byte(fmt.Sprintf("%s|%s|%d", week, mediaType, tmdbID)))
	return binary.BigEndian.Uint64(sum[:8])
}

// discoveriesSelection takes the first window titles of the given list (which
// is in `best` order), orders them by the rotation key of the week of now, ties
// falling back to the `best` order, and keeps the first limit. The titles keep
// their true score, votes and weighted rating: only their order and the
// selection change.
func discoveriesSelection(best []rankedTitle, window, limit int, now time.Time) []rankedTitle {
	if len(best) > window {
		best = best[:window]
	}
	week := rotationWeek(now)
	type keyed struct {
		title rankedTitle
		key   uint64
		rank  int
	}
	keyedTitles := make([]keyed, len(best))
	for i, t := range best {
		keyedTitles[i] = keyed{title: t, key: rotationKey(week, t.cand.MediaType, t.cand.TMDBID), rank: i}
	}
	sort.Slice(keyedTitles, func(i, j int) bool {
		a, b := keyedTitles[i], keyedTitles[j]
		if a.key != b.key {
			return a.key < b.key
		}
		return a.rank < b.rank
	})
	if len(keyedTitles) > limit {
		keyedTitles = keyedTitles[:limit]
	}
	out := make([]rankedTitle, len(keyedTitles))
	for i, k := range keyedTitles {
		out[i] = k.title
	}
	return out
}
