import { useState } from 'react'

import type { ReviewDocument } from '../../api/types'
import { ErrorNote } from '../../ui/ErrorNote'
import { MinusIcon, PlusIcon, RotateIcon } from '../../ui/icons'
import { useDocumentFile } from './api'
import { formatSize } from './format'
import { DOCUMENT_TITLES, pageLabel } from './texts'

type Props = {
  documents: ReviewDocument[]
  selected: number
  onSelect: (index: number) => void
}

/** UC-08 adım 2: belge sekmeleri, sayfa seçimi ve görüntü (yakınlaştırma, döndürme). */
export function DocumentViewer({ documents, selected, onSelect }: Props) {
  const document = documents[selected] ?? documents[0]
  return (
    <section aria-label="Belge görüntüleyici" className="viewer-column">
      <div role="tablist" aria-label="Belgeler" className="chips">
        {documents.map((doc, i) => (
          <button
            key={doc.id}
            type="button"
            role="tab"
            className="tab"
            aria-selected={doc.id === document.id}
            onClick={() => onSelect(i)}
          >
            {DOCUMENT_TITLES[doc.type]}
          </button>
        ))}
      </div>
      {/* Belge değişince sayfa, yakınlık ve dönüş sıfırlansın diye her belge kendi görüntüleyicisini alır. */}
      <FileViewer key={document.id} document={document} />
    </section>
  )
}

function FileViewer({ document }: { document: ReviewDocument }) {
  const [page, setPage] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const file = document.files[page] ?? document.files[0]
  const isPdf = file.contentType === 'application/pdf'
  const loaded = useDocumentFile(document.id, file.index)

  return (
    <div className="viewer">
      <div className="viewer-toolbar">
        <div role="group" aria-label="Sayfalar" className="segmented">
          {document.files.map((f, i) => (
            <button key={f.index} type="button" aria-pressed={i === page} onClick={() => setPage(i)}>
              {pageLabel(document.type, f.index)}
            </button>
          ))}
        </div>
        <span className="spacer" />
        {isPdf ? null : (
          <ImageTools zoom={zoom} onZoom={setZoom} onRotate={() => setRotation((r) => (r + 90) % 360)} />
        )}
        {loaded.url ? (
          <a className="button-tool" href={loaded.url} target="_blank" rel="noopener noreferrer">
            Yeni sekmede aç
          </a>
        ) : null}
      </div>
      <div className="viewer-stage">
        <StageContent url={loaded.url} error={loaded.error} isPdf={isPdf} zoom={zoom} rotation={rotation} alt={`${DOCUMENT_TITLES[document.type]}, ${pageLabel(document.type, file.index).toLocaleLowerCase('tr-TR')}`} />
      </div>
      <div className="viewer-info">
        {isPdf ? 'PDF' : 'Görsel'} · {formatSize(file.sizeBytes)} · şifreli depodan geçici olarak açıldı
      </div>
    </div>
  )
}

type StageProps = { url: string | null; error: boolean; isPdf: boolean; zoom: number; rotation: number; alt: string }

function StageContent({ url, error, isPdf, zoom, rotation, alt }: StageProps) {
  if (error) return <ErrorNote>Dosya açılamadı. Sayfayı yenileyip tekrar dene.</ErrorNote>
  if (!url) return <span className="muted">Dosya yükleniyor…</span>
  if (isPdf) {
    return (
      <object data={url} type="application/pdf" aria-label={alt} className="viewer-pdf">
        <a href={url} target="_blank" rel="noopener noreferrer">
          PDF'i yeni sekmede aç
        </a>
      </object>
    )
  }
  return <img src={url} alt={alt} className="viewer-image" style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} />
}

type ToolsProps = { zoom: number; onZoom: (zoom: number) => void; onRotate: () => void }

function ImageTools({ zoom, onZoom, onRotate }: ToolsProps) {
  return (
    <>
      <button type="button" className="icon-button" aria-label="Uzaklaştır" disabled={zoom <= 0.5} onClick={() => onZoom(zoom - 0.25)}>
        <MinusIcon size={18} />
      </button>
      <span className="zoom">{Math.round(zoom * 100)}%</span>
      <button type="button" className="icon-button" aria-label="Yakınlaştır" disabled={zoom >= 3} onClick={() => onZoom(zoom + 0.25)}>
        <PlusIcon size={18} />
      </button>
      <button type="button" className="button-tool" onClick={onRotate}>
        <RotateIcon size={16} /> Döndür
      </button>
    </>
  )
}
