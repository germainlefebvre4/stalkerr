-- Seed Test Data for Downloads Enrichment Feature
-- This script creates realistic test data for validating the enriched downloads display

-- Enable required PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Clean existing test data (optional - comment out to preserve existing data)
-- DELETE FROM download_info WHERE id > 0;
-- DELETE FROM processed_lines WHERE id > 0;
-- DELETE FROM movies WHERE id > 0;
-- DELETE FROM tvshows WHERE id > 0;

-- Reset sequences to start from a known point
-- SELECT setval('download_info_id_seq', 1, false);
-- SELECT setval('processed_lines_id_seq', 1, false);
-- SELECT setval('movies_id_seq', 1, false);
-- SELECT setval('tvshows_id_seq', 1, false);

-- =============================================================================
-- MOVIES - Complete downloads with various quality and year scenarios
-- =============================================================================

-- Movie 1: La Cité de Dieu (2002) - Perfect case
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (598, 'La Cité de Dieu', 2002, 'Crime, Drame', 130, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/city-of-god.m3u8',
    'completed',
    '/media/movies/La.Cite.de.Dieu.2002.1080p.BluRay.x264/La.Cite.de.Dieu.2002.1080p.BluRay.x264.mkv',
    4516241408,
    4516241408,
    4516241408,
    0,
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '1 hour',
    NOW() - INTERVAL '3 hours',
    NOW() - INTERVAL '1 hour'
) RETURNING id AS download_id_1;

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="City of God" group-title="VOD Movies"',
    'https://provider.com/stream/city-of-god.m3u8',
    encode(digest('city-of-god-2002', 'sha256'), 'hex'),
    'City of God',
    'VOD Movies',
    NOW() - INTERVAL '3 hours',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'La Cité de Dieu' AND tmdb_year = 2002),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '3 hours',
    NOW() - INTERVAL '1 hour',
    '1080p'
);

-- Movie 2: Matrix (1999) - 4K quality
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (603, 'The Matrix', 1999, 'Action, Science-Fiction', 136, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/matrix.m3u8',
    'completed',
    '/media/movies/The.Matrix.1999.2160p.UHD.BluRay.x265/The.Matrix.1999.2160p.mkv',
    8589934592,
    8589934592,
    8589934592,
    0,
    NOW() - INTERVAL '5 hours',
    NOW() - INTERVAL '3 hours',
    NOW() - INTERVAL '6 hours',
    NOW() - INTERVAL '3 hours'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="The Matrix" group-title="VOD Movies 4K"',
    'https://provider.com/stream/matrix.m3u8',
    encode(digest('matrix-1999-4k', 'sha256'), 'hex'),
    'The Matrix',
    'VOD Movies 4K',
    NOW() - INTERVAL '6 hours',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'The Matrix' AND tmdb_year = 1999),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '6 hours',
    NOW() - INTERVAL '3 hours',
    '2160p'
);

-- Movie 3: Avatar (2009) - Missing year in path (problem case)
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (19995, 'Avatar', 2009, 'Action, Aventure, Fantastique, Science-Fiction', 162, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/avatar.m3u8',
    'completed',
    '/media/movies/Avatar.BluRay.1080p.x264/avatar.mkv',
    7318349394,
    7318349394,
    7318349394,
    0,
    NOW() - INTERVAL '1 day',
    NOW() - INTERVAL '23 hours',
    NOW() - INTERVAL '1 day 1 hour',
    NOW() - INTERVAL '23 hours'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Avatar" group-title="VOD Movies"',
    'https://provider.com/stream/avatar.m3u8',
    encode(digest('avatar-2009', 'sha256'), 'hex'),
    'Avatar',
    'VOD Movies',
    NOW() - INTERVAL '1 day 1 hour',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'Avatar' AND tmdb_year = 2009),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '1 day 1 hour',
    NOW() - INTERVAL '23 hours',
    '1080p'
);

-- Movie 4: Inception (2010) - Year mismatch (wrong year in path)
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (27205, 'Inception', 2010, 'Action, Science-Fiction, Aventure', 148, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/inception.m3u8',
    'completed',
    '/media/movies/Inception.2011.720p.BluRay/inception.mp4',
    3221225472,
    3221225472,
    3221225472,
    0,
    NOW() - INTERVAL '2 days',
    NOW() - INTERVAL '2 days' + INTERVAL '2 hours',
    NOW() - INTERVAL '2 days',
    NOW() - INTERVAL '2 days' + INTERVAL '2 hours'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Inception" group-title="VOD Movies"',
    'https://provider.com/stream/inception.m3u8',
    encode(digest('inception-2010', 'sha256'), 'hex'),
    'Inception',
    'VOD Movies',
    NOW() - INTERVAL '2 days',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'Inception' AND tmdb_year = 2010),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '2 days',
    NOW() - INTERVAL '2 days' + INTERVAL '2 hours',
    '720p'
);

-- Movie 5: Pulp Fiction (1994) - Low quality (480p)
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (680, 'Pulp Fiction', 1994, 'Thriller, Crime', 154, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/pulp-fiction.m3u8',
    'completed',
    '/media/movies/Pulp.Fiction.1994.480p.DVDRip/pulp.fiction.avi',
    734003200,
    734003200,
    734003200,
    0,
    NOW() - INTERVAL '3 days',
    NOW() - INTERVAL '3 days' + INTERVAL '30 minutes',
    NOW() - INTERVAL '3 days',
    NOW() - INTERVAL '3 days' + INTERVAL '30 minutes'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Pulp Fiction" group-title="VOD Movies Classic"',
    'https://provider.com/stream/pulp-fiction.m3u8',
    encode(digest('pulp-fiction-1994', 'sha256'), 'hex'),
    'Pulp Fiction',
    'VOD Movies Classic',
    NOW() - INTERVAL '3 days',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'Pulp Fiction' AND tmdb_year = 1994),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '3 days',
    NOW() - INTERVAL '3 days' + INTERVAL '30 minutes',
    '480p'
);

-- =============================================================================
-- TV SHOWS - Various states and qualities
-- =============================================================================

-- TV Show 1: Breaking Bad S05E14 - Perfect case
INSERT INTO tvshows (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, season, episode, created_at, updated_at)
VALUES (1396, 'Breaking Bad', 2008, 'Drame, Crime', 5, 14, NOW(), NOW());

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/breaking-bad-s05e14.m3u8',
    'completed',
    '/media/tvshows/Breaking.Bad/Season.05/Breaking.Bad.S05E14.1080p.WEB-DL.mkv',
    1932735283,
    1932735283,
    1932735283,
    0,
    NOW() - INTERVAL '12 hours',
    NOW() - INTERVAL '11 hours',
    NOW() - INTERVAL '13 hours',
    NOW() - INTERVAL '11 hours'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, tv_show_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Breaking Bad S05E14" group-title="VOD Series"',
    'https://provider.com/stream/breaking-bad-s05e14.m3u8',
    encode(digest('breaking-bad-s05e14', 'sha256'), 'hex'),
    'Breaking Bad S05E14',
    'VOD Series',
    NOW() - INTERVAL '13 hours',
    'tvshows',
    (SELECT id FROM tvshows WHERE tmdb_title = 'Breaking Bad' AND season = 5 AND episode = 14),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '13 hours',
    NOW() - INTERVAL '11 hours',
    '1080p'
);

-- TV Show 2: Game of Thrones S08E06 - 4K
INSERT INTO tvshows (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, season, episode, created_at, updated_at)
VALUES (1399, 'Game of Thrones', 2011, 'Sci-Fi & Fantastique, Drame, Action & Aventure', 8, 6, NOW(), NOW());

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/got-s08e06.m3u8',
    'completed',
    '/media/tvshows/Game.of.Thrones/Season.08/Game.of.Thrones.S08E06.2160p.UHD.mkv',
    5368709120,
    5368709120,
    5368709120,
    0,
    NOW() - INTERVAL '1 day 6 hours',
    NOW() - INTERVAL '1 day 4 hours',
    NOW() - INTERVAL '1 day 7 hours',
    NOW() - INTERVAL '1 day 4 hours'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, tv_show_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Game of Thrones S08E06" group-title="VOD Series 4K"',
    'https://provider.com/stream/got-s08e06.m3u8',
    encode(digest('got-s08e06-4k', 'sha256'), 'hex'),
    'Game of Thrones S08E06 Finale',
    'VOD Series 4K',
    NOW() - INTERVAL '1 day 7 hours',
    'tvshows',
    (SELECT id FROM tvshows WHERE tmdb_title = 'Game of Thrones' AND season = 8 AND episode = 6),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '1 day 7 hours',
    NOW() - INTERVAL '1 day 4 hours',
    '2160p'
);

-- =============================================================================
-- FAILED DOWNLOADS
-- =============================================================================

-- Failed Movie: The Dark Knight (2008) - Failed with error
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (155, 'The Dark Knight', 2008, 'Drame, Action, Crime, Thriller', 152, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, error_message, started_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/dark-knight.m3u8',
    'failed',
    NULL,
    NULL,
    1073741824,
    4294967296,
    3,
    'HTTP 403 Forbidden - Link expired',
    NOW() - INTERVAL '6 hours',
    NOW() - INTERVAL '7 hours',
    NOW() - INTERVAL '5 hours'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="The Dark Knight" group-title="VOD Movies"',
    'https://provider.com/stream/dark-knight.m3u8',
    encode(digest('dark-knight-2008', 'sha256'), 'hex'),
    'The Dark Knight',
    'VOD Movies',
    NOW() - INTERVAL '7 hours',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'The Dark Knight' AND tmdb_year = 2008),
    (SELECT currval('download_info_id_seq')),
    'failed',
    NOW() - INTERVAL '7 hours',
    NOW() - INTERVAL '5 hours',
    '1080p'
);

-- Failed TV Show: The Office S02E01 - Network error
INSERT INTO tvshows (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, season, episode, created_at, updated_at)
VALUES (2316, 'The Office', 2005, 'Comédie', 2, 1, NOW(), NOW());

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, error_message, started_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/office-s02e01.m3u8',
    'failed',
    NULL,
    NULL,
    524288000,
    1048576000,
    5,
    'Network timeout - Connection reset by peer',
    NOW() - INTERVAL '4 hours',
    NOW() - INTERVAL '5 hours',
    NOW() - INTERVAL '3 hours 30 minutes'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, tv_show_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="The Office S02E01" group-title="VOD Comedy"',
    'https://provider.com/stream/office-s02e01.m3u8',
    encode(digest('office-s02e01', 'sha256'), 'hex'),
    'The Office S02E01 - The Dundies',
    'VOD Comedy',
    NOW() - INTERVAL '5 hours',
    'tvshows',
    (SELECT id FROM tvshows WHERE tmdb_title = 'The Office' AND season = 2 AND episode = 1),
    (SELECT currval('download_info_id_seq')),
    'failed',
    NOW() - INTERVAL '5 hours',
    NOW() - INTERVAL '3 hours 30 minutes',
    '720p'
);

-- =============================================================================
-- IN-PROGRESS DOWNLOADS
-- =============================================================================

-- Downloading: Interstellar (2014)
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (157336, 'Interstellar', 2014, 'Aventure, Drame, Science-Fiction', 169, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, locked_at, locked_by, started_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/interstellar.m3u8',
    'downloading',
    '/media/movies/Interstellar.2014.1080p.BluRay.x264/interstellar.mkv.part',
    NULL,
    2684354560,
    6442450944,
    0,
    NOW() - INTERVAL '30 minutes',
    'stalkeer-worker-1',
    NOW() - INTERVAL '45 minutes',
    NOW() - INTERVAL '1 hour',
    NOW() - INTERVAL '1 minute'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Interstellar" group-title="VOD Movies"',
    'https://provider.com/stream/interstellar.m3u8',
    encode(digest('interstellar-2014', 'sha256'), 'hex'),
    'Interstellar',
    'VOD Movies',
    NOW() - INTERVAL '1 hour',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'Interstellar' AND tmdb_year = 2014),
    (SELECT currval('download_info_id_seq')),
    'downloading',
    NOW() - INTERVAL '1 hour',
    NOW() - INTERVAL '1 minute',
    '1080p'
);

-- Retrying: Stranger Things S04E09
INSERT INTO tvshows (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, season, episode, created_at, updated_at)
VALUES (66732, 'Stranger Things', 2016, 'Sci-Fi & Fantastique, Mystère, Drame', 4, 9, NOW(), NOW());

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, last_retry_at, started_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/stranger-things-s04e09.m3u8',
    'retrying',
    '/media/tvshows/Stranger.Things/Season.04/Stranger.Things.S04E09.720p.WEB.mkv.part',
    NULL,
    897581056,
    1610612736,
    2,
    NOW() - INTERVAL '5 minutes',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '2 hours 30 minutes',
    NOW() - INTERVAL '5 minutes'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, tv_show_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Stranger Things S04E09" group-title="VOD Series"',
    'https://provider.com/stream/stranger-things-s04e09.m3u8',
    encode(digest('stranger-things-s04e09', 'sha256'), 'hex'),
    'Stranger Things S04E09 - The Piggyback',
    'VOD Series',
    NOW() - INTERVAL '2 hours 30 minutes',
    'tvshows',
    (SELECT id FROM tvshows WHERE tmdb_title = 'Stranger Things' AND season = 4 AND episode = 9),
    (SELECT currval('download_info_id_seq')),
    'downloading',
    NOW() - INTERVAL '2 hours 30 minutes',
    NOW() - INTERVAL '5 minutes',
    '720p'
);

-- =============================================================================
-- EDGE CASES
-- =============================================================================

-- Unknown format (.flv)
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (13, 'Forrest Gump', 1994, 'Comédie, Drame, Romance', 142, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/forrest-gump.m3u8',
    'completed',
    '/media/movies/Forrest.Gump.1994.DVDRip/forrest.gump.flv',
    1073741824,
    1073741824,
    1073741824,
    0,
    NOW() - INTERVAL '4 days',
    NOW() - INTERVAL '4 days' + INTERVAL '1 hour',
    NOW() - INTERVAL '4 days 1 hour',
    NOW() - INTERVAL '4 days' + INTERVAL '1 hour'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="Forrest Gump" group-title="VOD Classic Movies"',
    'https://provider.com/stream/forrest-gump.m3u8',
    encode(digest('forrest-gump-1994', 'sha256'), 'hex'),
    'Forrest Gump',
    'VOD Classic Movies',
    NOW() - INTERVAL '4 days 1 hour',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = 'Forrest Gump' AND tmdb_year = 1994),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '4 days 1 hour',
    NOW() - INTERVAL '4 days' + INTERVAL '1 hour',
    NULL
);

-- Ambiguous year: 2001 A Space Odyssey (1968)
INSERT INTO movies (tmdb_id, tmdb_title, tmdb_year, tmdb_genres, duration, created_at, updated_at)
VALUES (62, '2001: A Space Odyssey', 1968, 'Science-Fiction, Mystère, Aventure', 149, NOW(), NOW())
ON CONFLICT (tmdb_title, tmdb_year) DO NOTHING;

INSERT INTO download_info (url, status, download_path, file_size, bytes_downloaded, total_bytes, retry_count, started_at, completed_at, created_at, updated_at)
VALUES (
    'https://provider.com/stream/2001-space-odyssey.m3u8',
    'completed',
    '/media/movies/2001.A.Space.Odyssey.1968.720p.BluRay/2001.space.odyssey.mkv',
    3758096384,
    3758096384,
    3758096384,
    0,
    NOW() - INTERVAL '5 days',
    NOW() - INTERVAL '5 days' + INTERVAL '1 hour 30 minutes',
    NOW() - INTERVAL '5 days 1 hour',
    NOW() - INTERVAL '5 days' + INTERVAL '1 hour 30 minutes'
);

INSERT INTO processed_lines (line_content, line_url, line_hash, tvg_name, group_title, processed_at, content_type, movie_id, download_info_id, state, created_at, updated_at, resolution)
VALUES (
    '#EXTINF:-1 tvg-name="2001: A Space Odyssey" group-title="VOD Sci-Fi Classics"',
    'https://provider.com/stream/2001-space-odyssey.m3u8',
    encode(digest('2001-space-odyssey-1968', 'sha256'), 'hex'),
    '2001: A Space Odyssey',
    'VOD Sci-Fi Classics',
    NOW() - INTERVAL '5 days 1 hour',
    'movies',
    (SELECT id FROM movies WHERE tmdb_title = '2001: A Space Odyssey' AND tmdb_year = 1968),
    (SELECT currval('download_info_id_seq')),
    'downloaded',
    NOW() - INTERVAL '5 days 1 hour',
    NOW() - INTERVAL '5 days' + INTERVAL '1 hour 30 minutes',
    '720p'
);

-- TMDB enrichment (poster, synopsis, IMDb/TVDB ids), so the track details panel
-- renders like production. Keyed by tmdb_id and idempotent: it also fills rows
-- left over from an earlier seed run (the INSERTs above use ON CONFLICT DO NOTHING).
-- Poster paths are real TMDB paths served from https://image.tmdb.org/t/p/w342.
UPDATE movies AS m SET
    tmdb_genres = v.tmdb_genres,
    poster_path = v.poster_path,
    overview    = v.overview,
    imdb_id     = v.imdb_id
FROM (VALUES
    (598, 'Crime, Drame', '/k7eYdWvhYQyRQoU2TB2A2Xu2TfD.jpg', 'tt0317248', 'Dans les favelas de Rio de Janeiro, deux garçons grandissent sur des chemins opposés : l''un devient photographe, l''autre un redoutable chef de gang.'),
    (603, 'Action, Science-Fiction', '/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg', 'tt0133093', 'Programmeur le jour et hacker la nuit, Thomas Anderson découvre que le monde qu''il connaît n''est qu''une simulation et rejoint la rébellion contre les machines.'),
    (19995, 'Action, Aventure, Fantastique, Science-Fiction', '/kyeqWdyUXW608qlYkRqosgbbJyK.jpg', 'tt0499549', 'Sur la lointaine Pandora, un ancien marine paraplégique est envoyé infiltrer le peuple Na''vi, mais il se range peu à peu de leur côté.'),
    (27205, 'Action, Science-Fiction, Aventure', '/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg', 'tt1375666', 'Dom Cobb est un voleur spécialisé dans l''extraction de secrets enfouis dans les rêves. On lui propose l''inverse : implanter une idée dans l''esprit d''un héritier.'),
    (680, 'Thriller, Crime', '/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg', 'tt0110912', 'Deux tueurs à gages, la femme d''un gangster et un boxeur sur le déclin voient leurs destins s''entremêler dans le Los Angeles des années 90.'),
    (155, 'Drame, Action, Crime, Thriller', '/qJ2tW6WMUDux911r6m7haRef0WH.jpg', 'tt0468569', 'Batman, le commissaire Gordon et le procureur Harvey Dent s''allient contre la mafia de Gotham, mais le Joker sème le chaos dans la ville.'),
    (157336, 'Aventure, Drame, Science-Fiction', '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', 'tt0816692', 'Alors que la Terre se meurt, une équipe d''explorateurs franchit un trou de ver près de Saturne pour trouver une nouvelle planète habitable pour l''humanité.'),
    (13, 'Comédie, Drame, Romance', '/arw2vcBveWOVZr6pxd9XTd1TdQa.jpg', 'tt0109830', 'Forrest Gump, un homme simple d''esprit mais au grand cœur, traverse sans le vouloir plusieurs décennies d''histoire américaine.'),
    (62, 'Science-Fiction, Mystère, Aventure', '/ve72VxNqjGM69Uky4WTo2bK6rfq.jpg', 'tt0062622', 'Une expédition envoyée vers Jupiter à bord du vaisseau Discovery est confrontée à HAL 9000, l''ordinateur de bord, après la découverte d''un mystérieux monolithe.')
) AS v(tmdb_id, tmdb_genres, poster_path, imdb_id, overview)
WHERE m.tmdb_id = v.tmdb_id;

UPDATE tvshows AS t SET
    tmdb_genres = v.tmdb_genres,
    poster_path = v.poster_path,
    overview    = v.overview,
    imdb_id     = v.imdb_id,
    tvdb_id     = v.tvdb_id
FROM (VALUES
    (1396, 'Drame, Crime', '/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg', 'tt0903747', 81189,  'Professeur de chimie atteint d''un cancer, Walter White se lance dans la fabrication de méthamphétamine pour mettre sa famille à l''abri du besoin.'),
    (1399, 'Sci-Fi & Fantastique, Drame, Action & Aventure', '/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg', 'tt0944947', 121361, 'Sur les continents de Westeros et d''Essos, des familles nobles se disputent le Trône de fer pendant qu''une menace ancestrale se réveille au nord.'),
    (2316, 'Comédie', '/7DJKHzAi83BmQrWLrYYOqcoKfhR.jpg', 'tt0386676', 73244,  'Le quotidien des employés de la succursale de Scranton de l''entreprise de papier Dunder Mifflin, filmé sous forme de faux documentaire.'),
    (66732, 'Sci-Fi & Fantastique, Mystère, Drame', '/49WJfeN0moxb9IPfGn8AIqMGskD.jpg', 'tt4574334', 305288, 'Dans la petite ville de Hawkins, la disparition d''un enfant révèle des expériences secrètes et des forces surnaturelles venues d''une autre dimension.')
) AS v(tmdb_id, tmdb_genres, poster_path, imdb_id, tvdb_id, overview)
WHERE t.tmdb_id = v.tmdb_id;


-- M3U origin, as the importer stores it (internal/parser/parser.go): line_content is
-- 'EXTINF ...,<title>' + newline + stream URL, and line_number is the EXTINF line in the
-- source playlist (0 would show as "Unknown (legacy import)"). Idempotent.
UPDATE processed_lines SET
    line_content = '#EXTINF:-1 tvg-name="' || tvg_name || '" group-title="' || group_title || '",' || tvg_name || E'\n' || line_url
WHERE line_url IS NOT NULL
  AND line_content NOT LIKE '%' || E'\n' || '%';

UPDATE processed_lines SET line_number = 1000 + id * 2 WHERE line_number = 0;

-- Summary
SELECT 
    'Test data seed complete!' as message,
    (SELECT COUNT(*) FROM movies) as movies_count,
    (SELECT COUNT(*) FROM tvshows) as tvshows_count,
    (SELECT COUNT(*) FROM download_info) as downloads_count,
    (SELECT COUNT(*) FROM processed_lines) as processed_lines_count,
    (SELECT COUNT(*) FROM download_info WHERE status = 'completed') as completed_downloads,
    (SELECT COUNT(*) FROM download_info WHERE status = 'failed') as failed_downloads,
    (SELECT COUNT(*) FROM download_info WHERE status IN ('downloading', 'retrying')) as active_downloads;
