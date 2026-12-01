import React, { useEffect, useState } from 'react';
import { Listing } from '../types';
import { ListingCard } from './ListingCard';

// Each group of four is chronological: one wide card, then three compact cards.
// Card size never depends on the publisher, price, or advertising status.
export function LatestListings({ listings, favorites, onToggleFavorite, onSelect, resetKey }: {
  listings: Listing[];
  favorites: number[];
  onToggleFavorite: (id: number) => void;
  onSelect: (listing: Listing) => void;
  resetKey: string;
}) {
  const [visibleCount, setVisibleCount] = useState(12);
  useEffect(() => setVisibleCount(12), [resetKey]);
  return <div className="space-y-3">
    <div className="latest-listings" aria-label="إعلانات الدراجات">
      {listings.slice(0, visibleCount).map((listing, index) => <ListingCard
        key={listing.id}
        listing={listing}
        layout={index % 4 === 0 ? 'wide' : 'compact'}
        eager={index === 0}
        isFavorite={favorites.includes(listing.id)}
        onToggleFavorite={onToggleFavorite}
        onSelect={onSelect}
      />)}
    </div>
    {visibleCount < listings.length && <button type="button"
      onClick={() => setVisibleCount(count => count + 12)}
      className="load-more-bikes">
      عرض المزيد من الدراجات
    </button>}
  </div>;
}
