package api

import (
	"strings"

	"github.com/glefebvre/stalkeer/internal/config"
)

// TMDB keeps a genre list of its own for series, where some entries cover two
// movie genres ("Action & Adventure") or rename one ("War & Politics"). The
// filters work on the movie genres, so that one value selects both media types.
// A compound name may be left in English, or half translated, whatever the
// metadata language is.

// genreName is one movie genre in the supported metadata languages.
type genreName struct{ en, fr string }

var (
	genreAction    = genreName{"Action", "Action"}
	genreAdventure = genreName{"Adventure", "Aventure"}
	genreSciFi     = genreName{"Science Fiction", "Science-Fiction"}
	genreFantasy   = genreName{"Fantasy", "Fantastique"}
	genreWar       = genreName{"War", "Guerre"}
)

// compoundGenres maps a series genre, in lower case, to the movie genres it
// covers. Every key holds "&", which canonicalGenres relies on.
var compoundGenres = map[string][]genreName{
	"action & adventure":            {genreAction, genreAdventure},
	"action & aventure":             {genreAction, genreAdventure},
	"sci-fi & fantasy":              {genreSciFi, genreFantasy},
	"sci-fi & fantastique":          {genreSciFi, genreFantasy},
	"science-fiction & fantastique": {genreSciFi, genreFantasy},
	"war & politics":                {genreWar},
	"guerre & politique":            {genreWar},
}

// suggestionsMetadataLanguage is the configured TMDB language, the one the
// stored genre names are in; replaceable in tests.
var suggestionsMetadataLanguage = func() string {
	if cfg := config.Get(); cfg != nil {
		return cfg.TMDB.Language
	}
	return ""
}

// genreVocabulary translates series genres into movie genres, for one language.
type genreVocabulary struct {
	french, english bool
}

func newGenreVocabulary(language string) genreVocabulary {
	language = strings.ToLower(language)
	return genreVocabulary{
		french:  strings.HasPrefix(language, "fr"),
		english: language == "" || strings.HasPrefix(language, "en"),
	}
}

// canonicalGenres returns the movie genres the stored name stands for, or nil
// when the name stands for itself: a movie genre, a series genre with no movie
// counterpart, or any name in a language without a translation here.
func (v genreVocabulary) canonicalGenres(name string) []string {
	if !(v.french || v.english) || !strings.Contains(name, "&") {
		return nil
	}
	covered := compoundGenres[strings.ToLower(name)]
	names := make([]string, len(covered))
	for i, g := range covered {
		if v.french {
			names[i] = g.fr
		} else {
			names[i] = g.en
		}
	}
	if len(names) == 0 {
		return nil
	}
	return names
}

// matches reports whether the stored genres hold the genre called name, either
// as stored or through a series genre that covers it. Like hasGenre, it compares
// whole names without case.
func (v genreVocabulary) matches(stored *string, name string) bool {
	if hasGenre(stored, name) {
		return true
	}
	name = strings.TrimSpace(name)
	if stored == nil || name == "" {
		return false
	}
	for rest, g, ok := *stored, "", true; ok; {
		if g, rest, ok = nextGenre(rest); ok {
			for _, canonical := range v.canonicalGenres(g) {
				if strings.EqualFold(canonical, name) {
					return true
				}
			}
		}
	}
	return false
}
