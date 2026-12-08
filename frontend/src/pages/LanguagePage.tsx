import { languages, useLanguage, type Language } from '../lib/language'

export default function LanguagePage() {
  const { t, language, setLanguage } = useLanguage()
  return <div className="container-page max-w-xl py-10">
    <h1 className="mb-4 text-4xl font-semibold" lang={language}>{t('Interface language')}</h1>
    <fieldset className="space-y-2">
      <legend className="sr-only">{t('Interface language')}</legend>
      {Object.entries(languages).map(([code, label]) => <label key={code} className="flex min-h-11 items-center gap-3" lang={code}>
        <input type="radio" name="language" checked={language === code} onChange={() => setLanguage(code as Language)} />{label}
      </label>)}
    </fieldset>
    <p className="mt-4">{t('Regional navigation is a draft. Some pages and lessons use English.')}</p>
  </div>
}
