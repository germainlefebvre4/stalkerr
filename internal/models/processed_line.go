package models

import "time"

// ContentType represents the type of media content
type ContentType string

const (
	ContentTypeMovies        ContentType = "movies"
	ContentTypeTVShows       ContentType = "tvshows"
	ContentTypeChannels      ContentType = "channels"
	ContentTypeUncategorized ContentType = "uncategorized"
)

// ProcessingState represents the state of a processed line
type ProcessingState string

const (
	StateProcessed   ProcessingState = "processed"
	StatePending     ProcessingState = "pending"
	StateDownloading ProcessingState = "downloading"
	StateOrganizing  ProcessingState = "organizing"
	StateDownloaded  ProcessingState = "downloaded"
	StateFailed      ProcessingState = "failed"
	StateCancelled   ProcessingState = "cancelled"
)

// AllProcessingStates lists every ProcessingState constant. Code that must
// account for each state (e.g. per-state aggregates) iterates over it;
// TestAllProcessingStatesListsEveryConstant fails when a constant is added
// without being listed here.
var AllProcessingStates = []ProcessingState{
	StateProcessed,
	StatePending,
	StateDownloading,
	StateOrganizing,
	StateDownloaded,
	StateFailed,
	StateCancelled,
}

// ProcessedLine represents an M3U playlist line with polymorphic relationships
type ProcessedLine struct {
	ID              uint            `gorm:"primaryKey" json:"id"`
	LineContent     string          `gorm:"type:text;not null" json:"line_content"`
	LineURL         *string         `gorm:"type:text" json:"line_url,omitempty"`
	SourceName      string          `gorm:"type:varchar(100);not null;default:'default';uniqueIndex:idx_processed_lines_source_hash,priority:1" json:"source_name"`
	LineHash        string          `gorm:"type:varchar(64);not null;uniqueIndex:idx_processed_lines_source_hash,priority:2" json:"line_hash"`
	LineNumber      int             `gorm:"type:integer;not null;default:0" json:"line_number"`
	TvgName         string          `gorm:"type:varchar(255);not null;index:idx_processed_lines_m3u" json:"tvg_name"`
	GroupTitle      string          `gorm:"type:varchar(255);not null;index:idx_processed_lines_m3u" json:"group_title"`
	ProcessedAt     time.Time       `gorm:"not null" json:"processed_at"`
	ContentType     ContentType     `gorm:"type:varchar(20);not null;index:idx_processed_lines_content" json:"content_type"`
	Resolution      *string         `gorm:"type:varchar(10)" json:"resolution,omitempty"`
	Language        *string         `gorm:"type:varchar(10)" json:"language,omitempty"`
	FrenchVariant   *string         `gorm:"type:varchar(10)" json:"french_variant,omitempty"`
	ChannelID       *uint           `gorm:"index" json:"channel_id,omitempty"`
	MovieID         *uint           `gorm:"index" json:"movie_id,omitempty"`
	TVShowID        *uint           `gorm:"index" json:"tvshow_id,omitempty"`
	UncategorizedID *uint           `gorm:"index" json:"uncategorized_id,omitempty"`
	DownloadInfoID  *uint           `gorm:"index:idx_processed_lines_download" json:"download_info_id,omitempty"`
	ProcessingLogID *uint           `gorm:"index" json:"processing_log_id,omitempty"`
	State           ProcessingState `gorm:"type:varchar(50);not null;default:processed;index:idx_processed_lines_content" json:"state"`
	OverrideBy      *string         `gorm:"type:varchar(50)" json:"override_by,omitempty"`
	OverrideAt      *time.Time      `json:"override_at,omitempty"`
	DownloadedAt    *time.Time      `json:"downloaded_at,omitempty"`
	CreatedAt       time.Time       `gorm:"not null;index:idx_processed_lines_created_at" json:"created_at"`
	UpdatedAt       time.Time       `gorm:"not null" json:"updated_at"`

	// Associations
	Movie  *Movie  `gorm:"foreignKey:MovieID;constraint:OnDelete=CASCADE" json:"movie,omitempty"`
	TVShow *TVShow `gorm:"foreignKey:TVShowID;constraint:OnDelete=CASCADE" json:"tvshow,omitempty"`
}

// TableName specifies the table name for ProcessedLine
func (ProcessedLine) TableName() string {
	return "processed_lines"
}
