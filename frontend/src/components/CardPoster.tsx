interface CardPosterProps {
  url: string;
  onError: () => void;
}

// Decorative: the card button already names the title.
export function CardPoster({ url, onError }: CardPosterProps) {
  return (
    <img className="title-card-poster" src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onError} />
  );
}
