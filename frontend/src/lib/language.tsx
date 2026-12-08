import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { readJSON, writeJSON } from './storage'

const hindi = {
  Explore: 'कला खोजें', Learn: 'सीखें', Analyse: 'विश्लेषण', 'Art Coach': 'कला मार्गदर्शक', Portfolio: 'मेरी कला',
  Menu: 'मेनू', Community: 'समुदाय', Artisans: 'कारीगर', Marketplace: 'बाज़ार', Messages: 'संदेश', About: 'परिचय', Credits: 'श्रेय',
  'Log in': 'लॉग इन', 'Upload Your Artwork': 'अपनी कलाकृति अपलोड करें', 'Select Art Form': 'कला शैली चुनें',
  'Analysing Your Artwork': 'कलाकृति का विश्लेषण जारी है', 'We could not read this image. It may be corrupted.': 'चित्र पढ़ा नहीं जा सका। फ़ाइल खराब हो सकती है।',
  'This image is larger than 10 MB. Please choose a smaller file.': 'चित्र 10 MB से बड़ा है। छोटी फ़ाइल चुनें।',
  Next: 'आगे' , Back: 'पीछे', Cancel: 'रद्द करें',
  'Choose a file': 'फ़ाइल चुनें', 'Drag and drop your image here': 'चित्र यहाँ खींचकर छोड़ें',
  'Take a photo': 'फ़ोटो लें', 'Try with a sample': 'उदाहरण आज़माएँ', 'Analyse artwork': 'कलाकृति का विश्लेषण करें',
  'Analysis Results': 'विश्लेषण के परिणाम', 'Learning paths': 'सीखने के मार्ग', 'Mark lesson complete': 'पाठ पूरा करें',
  'Save lesson': 'पाठ सहेजें', 'New Chat': 'नई बातचीत', 'Send message': 'संदेश भेजें', 'Voice input': 'आवाज़ से लिखें',
  'Type your message': 'अपना संदेश लिखें', 'Uploading your image': 'चित्र अपलोड हो रहा है',
  'Reviewing your image': 'चित्र की जाँच जारी है', 'Preparing feedback': 'सुझाव तैयार हो रहे हैं',
  'Private to this browser or your signed-in account. Uploads expire after 24 hours.':
    'इसे केवल इस ब्राउज़र या आपके खाते से देखा जा सकता है। अपलोड किए गए चित्र 24 घंटे बाद हटा दिए जाते हैं।',
  'Unsupported file type. Please upload a JPG, PNG or WEBP image.': 'इस फ़ाइल का प्रकार समर्थित नहीं है। JPG, PNG या WebP चित्र अपलोड करें।',
  'This file is empty.': 'फ़ाइल खाली है। कोई दूसरा चित्र चुनें।',
}
type Label = keyof typeof hindi
type Language = 'en' | 'hi'
const Context = createContext({ language: 'en' as Language, toggle: () => {}, t: (label: Label) => label as string })

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => readJSON<Language>('pp_interface_language', 'en') === 'hi' ? 'hi' : 'en')
  useEffect(() => { writeJSON('pp_interface_language', language) }, [language])
  return <Context.Provider value={{ language, toggle: () => setLanguage((current) => current === 'en' ? 'hi' : 'en'), t: (label) => language === 'hi' ? hindi[label] : label }}>{children}</Context.Provider>
}

export function useLanguage() {
  return useContext(Context)
}

export type { Label }
