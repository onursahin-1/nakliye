import { ApiError } from '../../api/client'
import { ErrorNote } from '../../ui/ErrorNote'
import { formatDate } from '../review/format'
import { type AdminRating, useCommentVisibility, useUserRatings } from './api'

const stars = (score: number) => '★'.repeat(score) + '☆'.repeat(5 - score)

/**
 * UC-06 5a: kullanıcının aldığı puanlar. Yönetici uygunsuz yorumu gizler; puan ortalamada kalır. Yanlışlıkla gizlenen
 * yorum geri açılabilir. Puanlayanın adı yalnızca burada, şikâyeti değerlendirmek için görünür.
 */
export function RatingsSection({ userId }: { userId: string }) {
  const ratings = useUserRatings(userId)
  const visibility = useCommentVisibility(userId)

  return (
    <section className="card stack-sm" aria-labelledby="ratings-title">
      <h2 id="ratings-title" className="section-title">
        Aldığı puanlar ve yorumlar
      </h2>
      {ratings.isPending ? <p className="muted">Puanlar yükleniyor…</p> : null}
      {ratings.isError ? <ErrorNote>{ratings.error instanceof ApiError ? ratings.error.message : 'Puanlar yüklenemedi.'}</ErrorNote> : null}
      {ratings.data?.length === 0 ? <p className="muted">Henüz puan almamış.</p> : null}
      {visibility.isError ? <ErrorNote>{visibility.error instanceof ApiError ? visibility.error.message : 'İşlem yapılamadı.'}</ErrorNote> : null}
      <ul className="history">
        {ratings.data?.map((rating) => (
          <RatingRow
            key={rating.id}
            rating={rating}
            busy={visibility.isPending && visibility.variables?.ratingId === rating.id}
            onToggle={() => visibility.mutate({ ratingId: rating.id, hide: !rating.commentHidden })}
          />
        ))}
      </ul>
    </section>
  )
}

function RatingRow({ rating, busy, onToggle }: { rating: AdminRating; busy: boolean; onToggle: () => void }) {
  return (
    <li aria-label={`${rating.raterName}: ${rating.overall} yıldız`}>
      <div>
        <strong aria-hidden>{stars(rating.overall)}</strong> · {rating.raterName} · {formatDate(rating.createdAt)}
      </div>
      {rating.comment ? (
        <div className="stack-sm">
          <p className={rating.commentHidden ? 'muted' : undefined}>
            {rating.commentHidden ? <span className="pill pill-muted">Gizlendi</span> : null} “{rating.comment}”
          </p>
          <button type="button" className="link-button" disabled={busy} onClick={onToggle}>
            {rating.commentHidden ? 'Yorumu yeniden yayınla' : 'Yorumu gizle'}
          </button>
        </div>
      ) : (
        <p className="muted">Yorum yok.</p>
      )}
    </li>
  )
}
