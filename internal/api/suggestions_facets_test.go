package api

import (
	"slices"
	"testing"
)

func strp(s string) *string { return &s }

func TestSplitGenres(t *testing.T) {
	cases := []struct {
		name   string
		stored *string
		want   []string
	}{
		{"nil", nil, nil},
		{"empty", strp(""), []string{}},
		{"blank", strp("   "), []string{}},
		{"single", strp("Drama"), []string{"Drama"}},
		{"several", strp("Action, Science Fiction, Thriller"), []string{"Action", "Science Fiction", "Thriller"}},
		{"ampersand name", strp("Action & Adventure, Drama"), []string{"Action & Adventure", "Drama"}},
		{"extra spaces", strp("  Drama ,  Comedy  "), []string{"Drama", "Comedy"}},
		{"comma without space is not a separator", strp("Drama,Comedy"), []string{"Drama,Comedy"}},
		{"empty entries", strp("Drama, , Comedy"), []string{"Drama", "Comedy"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := splitGenres(tc.stored)
			if !slices.Equal(got, tc.want) && !(len(got) == 0 && len(tc.want) == 0) {
				t.Errorf("splitGenres(%v) = %q, want %q", tc.stored, got, tc.want)
			}
		})
	}
}

func TestHasGenre(t *testing.T) {
	cases := []struct {
		name   string
		stored *string
		genre  string
		want   bool
	}{
		{"exact", strp("Drama, Thriller"), "Thriller", true},
		{"case-insensitive", strp("Drama, Thriller"), "thriller", true},
		{"upper case query", strp("Drama, Thriller"), "DRAMA", true},
		{"whole name only", strp("Science Fiction"), "Fiction", false},
		{"prefix is not a match", strp("Science Fiction"), "Science", false},
		{"composite name", strp("Action & Adventure, Drama"), "Action & Adventure", true},
		{"part of a composite name", strp("Action & Adventure"), "Action", false},
		{"movie spelling is not the tv one", strp("Action, Adventure"), "Action & Adventure", false},
		{"query is trimmed", strp("Drama"), "  Drama ", true},
		{"empty stored value", strp(""), "Drama", false},
		{"nil stored value", nil, "Drama", false},
		{"empty query", strp("Drama"), "", false},
		{"blank query", strp("Drama"), "   ", false},
		{"accents are significant", strp("Fantastique"), "Fantastiqué", false},
		{"accented name", strp("Comédie, Drame"), "comédie", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := hasGenre(tc.stored, tc.genre); got != tc.want {
				t.Errorf("hasGenre(%v, %q) = %v, want %v", tc.stored, tc.genre, got, tc.want)
			}
		})
	}
}

func TestDecadeOf(t *testing.T) {
	cases := map[int]int{
		0: 0, -1990: 0, 1: 0,
		1980: 1980, 1989: 1980, 1990: 1990, 1999: 1990,
		2000: 2000, 2026: 2020,
	}
	for year, want := range cases {
		if got := decadeOf(year); got != want {
			t.Errorf("decadeOf(%d) = %d, want %d", year, got, want)
		}
	}
}
