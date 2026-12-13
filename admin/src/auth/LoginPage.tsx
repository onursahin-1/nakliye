import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { ApiError } from '../api/client'
import { Brand } from '../app/Layout'
import { ErrorNote } from '../ui/ErrorNote'
import { LockIcon } from '../ui/icons'
import { authApi, formatPhone, toE164 } from './authApi'

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : 'Beklenmeyen bir hata oluştu.')

/** Yönetici girişi: telefon → SMS kodu. Numara yönetici değilse sunucu oturum açmaz. */
export function LoginPage() {
  const [phone, setPhone] = useState<string | null>(null)
  const [devCode, setDevCode] = useState<string | null>(null)

  return (
    <div className="login">
      <aside className="login-intro">
        <Brand />
        <div className="login-intro-text">
          <p className="hero-kicker hero-kicker-accent">YÖNETİCİ PANELİ</p>
          <p className="login-slogan">Başvurular, hesaplar ve itirazlar tek yerde.</p>
          <dl className="stat-strip" aria-label="Giriş bilgisi">
            <div className="stat">
              <dt>Giriş</dt>
              <dd>
                <span className="stat-value">Tek kullanımlık kod</span>
              </dd>
            </div>
            <div className="stat stat-highlight">
              <dt>Oturum</dt>
              <dd>
                <span className="stat-value">12 saat</span>
              </dd>
            </div>
          </dl>
        </div>
      </aside>
      <main className="login-main">
        <div className="login-card">
          {phone ? (
            <CodeStep phone={phone} devCode={devCode} onChangePhone={() => setPhone(null)} />
          ) : (
            <PhoneStep
              onSent={(sentTo, code) => {
                setPhone(sentTo)
                setDevCode(code)
              }}
            />
          )}
          <div className="note">
            <LockIcon />
            <span>Yönetici hesapları uygulamadan açılamaz; sunucu ayarlarında tanımlanır. Oturum 12 saat sonra kapanır.</span>
          </div>
        </div>
      </main>
    </div>
  )
}

function PhoneStep({ onSent }: { onSent: (phone: string, devCode: string | null) => void }) {
  const [input, setInput] = useState('')
  const [invalid, setInvalid] = useState(false)
  const request = useMutation({
    mutationFn: (phone: string) => authApi.requestCode(phone),
    onSuccess: (result, phone) => onSent(phone, result.devCode),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const phone = toE164(input)
    setInvalid(phone === null)
    if (phone) request.mutate(phone)
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1>Yönetici girişi</h1>
      <p className="lead">Yönetici olarak tanımlı telefon numarana tek kullanımlık kod göndereceğiz.</p>
      <label htmlFor="phone" className="label">
        Telefon numarası
      </label>
      <div className="phone-input">
        <span>+90</span>
        <input
          id="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="5XX XXX XX XX"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </div>
      {invalid ? <ErrorNote>Numarayı 5 ile başlayan 10 hane olarak yaz.</ErrorNote> : null}
      {request.isError ? <ErrorNote>{errorText(request.error)}</ErrorNote> : null}
      <button type="submit" className="button-primary" disabled={request.isPending}>
        {request.isPending ? 'Gönderiliyor…' : 'Kod gönder'}
      </button>
    </form>
  )
}

type CodeStepProps = { phone: string; devCode: string | null; onChangePhone: () => void }

function CodeStep({ phone, devCode, onChangePhone }: CodeStepProps) {
  const [code, setCode] = useState('')
  const verify = useMutation({ mutationFn: () => authApi.verifyAdmin(phone, code) })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (code.length === 6) verify.mutate()
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1>Kodu gir</h1>
      <p className="lead">
        {formatPhone(phone)} numarasına gönderilen 6 haneli kodu yaz.{' '}
        <button type="button" className="link-button" onClick={onChangePhone}>
          Numarayı değiştir
        </button>
      </p>
      <label htmlFor="code" className="label">
        Doğrulama kodu
      </label>
      <input
        id="code"
        className={verify.isError ? 'code-input code-input-error' : 'code-input'}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      {devCode ? <p className="hint">Geliştirme ortamı: kod {devCode}</p> : null}
      {verify.isError ? <ErrorNote>{errorText(verify.error)}</ErrorNote> : null}
      <button type="submit" className="button-primary" disabled={code.length !== 6 || verify.isPending}>
        {verify.isPending ? 'Kontrol ediliyor…' : 'Giriş yap'}
      </button>
    </form>
  )
}
