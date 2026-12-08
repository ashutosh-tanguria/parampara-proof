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
  'Practice plan': 'अभ्यास योजना', 'Source-based guidance': 'स्रोत-आधारित मार्गदर्शन', 'Open lesson': 'पाठ खोलें', Saved: 'सहेजा गया',
  'Measured image observations': 'चित्र के माप पर आधारित अवलोकन',
  'Evidence and limitations': 'साक्ष्य और सीमाएँ', 'Computer vision estimate': 'चित्र विश्लेषण का अनुमान', 'Unable to assess': 'आकलन संभव नहीं',
  Uncertainty: 'अनिश्चितता', 'AI-assisted explanation': 'एआई की मदद से व्याख्या', 'Request AI-assisted explanation': 'एआई से व्याख्या माँगें',
  'Enhanced AI is unavailable. The local report and practice plan are available above.': 'एआई व्याख्या उपलब्ध नहीं है। रिपोर्ट और अभ्यास योजना ऊपर उपलब्ध हैं।',
  'Share this tradition, assessment status and uncertainty flags with the configured AI provider for this request. The provider also receives public lessons and excerpts.':
    'इस अनुरोध के लिए कला परंपरा, आकलन की स्थिति और अनिश्चितता की जानकारी एआई सेवा से साझा करें। सेवा को सार्वजनिक पाठ और उनके अंश भी भेजे जाते हैं।',
  'Interactive Art Studio': 'इंटरैक्टिव कला कार्यशाला', Courses: 'पाठ्यक्रम', Workshops: 'कार्यशालाएँ', 'Artisan studio': 'कलाकार का कार्यस्थल', Orders: 'ऑर्डर', Operations: 'संचालन',
  'Offline lessons': 'ऑफ़लाइन पाठ', 'You are offline': 'आप ऑफ़लाइन हैं', 'Interface language': 'इंटरफ़ेस की भाषा',
  'Visual Arts': 'दृश्य कला', Dance: 'नृत्य', Practitioners: 'कलाकार एवं गुरु', 'AI Coach': 'एआई मार्गदर्शक',
  'My Learning': 'मेरा अध्ययन', 'Mudra Studio': 'मुद्रा स्टूडियो', Learning: 'अध्ययन',
  'Regional navigation is a draft. Some pages and lessons use English.': 'क्षेत्रीय नेविगेशन का प्रारूप है। कुछ पृष्ठ और पाठ अंग्रेज़ी में हैं।',
}
type Label = keyof typeof hindi
export const languages = { en: 'English', hi: 'हिन्दी', bn: 'বাংলা', or: 'ଓଡ଼ିଆ', mr: 'मराठी' } as const
type Language = keyof typeof languages
const regional: Record<'bn' | 'or' | 'mr', Partial<Record<Label, string>>> = {
  bn: { 'Interactive Art Studio': 'ইন্টারঅ্যাক্টিভ শিল্প কর্মশালা', Courses: 'পাঠক্রম', Explore: 'অন্বেষণ', Analyse: 'বিশ্লেষণ', Learn: 'শিখুন', 'Art Coach': 'শিল্প সহায়ক', Menu: 'মেনু', 'Log in': 'প্রবেশ করুন',
    Artisans: 'শিল্পী', Marketplace: 'বাজার', Community: 'সম্প্রদায়', Portfolio: 'কাজের সংগ্রহ', Workshops: 'কর্মশালা', Orders: 'অর্ডার',
    'Offline lessons': 'অফলাইন পাঠ', 'Interface language': 'ইন্টারফেসের ভাষা', 'You are offline': 'আপনি অফলাইনে আছেন' },
  or: { 'Interactive Art Studio': 'ଇଣ୍ଟରାକ୍ଟିଭ୍ କଳା କର୍ମଶାଳା', Courses: 'ପାଠ୍ୟକ୍ରମ', Explore: 'ଅନ୍ୱେଷଣ', Analyse: 'ବିଶ୍ଳେଷଣ', Learn: 'ଶିଖନ୍ତୁ', 'Art Coach': 'କଳା ସହାୟକ', Menu: 'ମେନୁ', 'Log in': 'ଲଗ୍ ଇନ୍',
    Artisans: 'କଳାକାର', Marketplace: 'ବଜାର', Community: 'ସମୁଦାୟ', Portfolio: 'କାର୍ଯ୍ୟ ସଂଗ୍ରହ', Workshops: 'କର୍ମଶାଳା', Orders: 'ଅର୍ଡର',
    'Offline lessons': 'ଅଫଲାଇନ୍ ପାଠ', 'Interface language': 'ଇଣ୍ଟରଫେସର ଭାଷା', 'You are offline': 'ଆପଣ ଅଫଲାଇନ୍ ଅଛନ୍ତି' },
  mr: { 'Interactive Art Studio': 'परस्परसंवादी कला कार्यशाळा', Courses: 'अभ्यासक्रम', Explore: 'शोधा', Analyse: 'विश्लेषण', Learn: 'शिका', 'Art Coach': 'कला सहाय्यक', Menu: 'मेनू', 'Log in': 'लॉग इन',
    Artisans: 'कलाकार', Marketplace: 'बाजारपेठ', Community: 'समुदाय', Portfolio: 'कलाकृती संग्रह', Workshops: 'कार्यशाळा', Orders: 'ऑर्डर',
    'Offline lessons': 'ऑफलाइन धडे', 'Interface language': 'इंटरफेसची भाषा', 'You are offline': 'तुम्ही ऑफलाइन आहात' },
}
const Context = createContext({
  language: 'en' as Language, toggle: () => {}, setLanguage: (_language: Language) => { void _language }, t: (label: Label) => label as string,
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = readJSON<Language>('pp_interface_language', 'en')
    return Object.hasOwn(languages, saved) ? saved : 'en'
  })
  useEffect(() => { writeJSON('pp_interface_language', language) }, [language])
  const t = (label: Label) => language === 'en' ? label : language === 'hi' ? hindi[label] : regional[language][label] ?? label
  return <Context.Provider value={{ language, setLanguage, toggle: () => setLanguage((current) => current === 'en' ? 'hi' : 'en'), t }}>{children}</Context.Provider>
}

export function useLanguage() {
  return useContext(Context)
}

export type { Label, Language }
