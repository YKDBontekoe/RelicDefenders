import './opening.css';
import { opening, skipOpening, titleOut } from '../../play/opening';
import { preparing } from '../../frames';
import { capture } from '../../play/controls';
import { touchUI } from '../../play/touchViewport';
import { padActive } from '../../settings';

/** The name of the region while the battlefield loads and the camera sweeps in. */
export function MissionOpening() {
  const news = opening.value;
  if (!news) return null;
  const loading = preparing.value;
  const skip = () => {
    if (skipOpening()) void capture();
  };
  return (
    <div
      class="opening"
      key={news.key}
      data-loading={loading || undefined}
      data-leaving={titleOut.value || undefined}
      role="region"
      aria-label="Mission opening"
      onClick={skip}
    >
      <div class="openingTitle" role="status">
        <span>{news.activity}</span>
        <h1>{news.region}</h1>
        <i aria-hidden="true" />
        <p>{loading ? 'Preparing the battlefield…' : news.detail}</p>
      </div>
      {!loading && (
        <button>
          {touchUI.value ? 'Tap to skip' : padActive.value ? 'Any button to skip' : 'Any key to skip'}
        </button>
      )}
    </div>
  );
}
