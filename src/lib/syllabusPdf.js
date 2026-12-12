import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

const SECTION_HINT = /^(?:(?:unit|module|section|chapter|part)\s*[\w.-]+\s*[:.)-]?|\d+(?:\.\d+)*\s*[.)-])\s*\S/i
const BULLET = /^(?:[•●▪◦*-]|\d+[.)])\s*/
const UNIT_MARKER = /\b(?:unit|module|section|chapter)\s*[-:]?\s*(?:\d+|[ivx]+|[a-z])\s*[:.-]\s*/gi

function syllabusOnly(text) {
  const start = text.search(/\bsyllabus\s*:/i)
  if (start < 0) return text
  const endMatch = /\b(?:self[- ]study|laboratory work|suggested readings|references|textbooks)\s*:/i.exec(text.slice(start + 8))
  return text.slice(start + 8, endMatch ? start + 8 + endMatch.index : undefined)
}

function parseUnits(text) {
  const syllabus = syllabusOnly(text)
  const matches = [...syllabus.matchAll(UNIT_MARKER)]
  if (!matches.length) return null
  return matches.map((match, index) => {
    const contentStart = match.index + match[0].length
    const contentEnd = matches[index + 1]?.index ?? syllabus.length
    const body = syllabus.slice(contentStart, contentEnd).replace(/\s+/g, ' ').trim()
    const titleMatch = /^(.{2,100}?)(?:\s+\d{1,3}\s+|\s{2,})/.exec(body)
    const name = titleMatch ? titleMatch[1].trim() : `Unit ${index + 1}`
    let topicText = titleMatch ? body.slice(titleMatch[0].length) : body
    topicText = topicText.replace(/^\d{1,3}\s+/, '')
    const topics = topicText.split(/[;,]/).map(item => item.replace(BULLET, '').trim()).filter(item => item.length >= 3)
    return { name: `Unit ${index + 1}: ${name}`, topics: [...new Set(topics)] }
  }).filter(section => section.topics.length)
}

export async function extractPdfText(file) {
  if (!file || (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf'))) throw new Error('Choose a PDF syllabus file.')
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a PDF smaller than 20 MB.')
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const bytes = new Uint8Array(await file.arrayBuffer())
  const document = await pdfjs.getDocument({ data: bytes }).promise
  const pages = []

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    const rows = new Map()
    for (const item of content.items) {
      if (!item.str?.trim()) continue
      const y = Math.round(item.transform?.[5] || 0)
      rows.set(y, [...(rows.get(y) || []), item.str.trim()])
    }
    pages.push([...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, words]) => words.join(' ')).join('\n'))
  }

  const text = pages.join('\n').replace(/[\t\u00a0]+/g, ' ').replace(/\s+\n/g, '\n')
  if (text.replace(/\s/g, '').length < 30) {
    throw new Error('No selectable text was found. This looks like a scanned PDF; OCR support is not included yet.')
  }
  return text
}

export function structureSyllabus(text) {
  const units = parseUnits(text)
  if (units?.length) return units

  const sections = []
  const syllabus = syllabusOnly(text)
  let current = { name: 'Syllabus Topics', topics: [] }
  for (const sourceLine of syllabus.split(/\r?\n|(?<=[.;])\s+(?=[A-Z])/)) {
    const line = sourceLine.replace(/\s+/g, ' ').trim()
    if (line.length < 3 || /^page\s+\d+/i.test(line) || /^(?:course outcomes?|suggested readings?|references?|textbooks?|laboratory work|self[- ]study)\s*:/i.test(line)) continue
    const headingLike = SECTION_HINT.test(line) || (line.length < 90 && line === line.toUpperCase() && /[A-Z]/.test(line))
    if (headingLike && current.topics.length) {
      sections.push(current)
      current = { name: line.replace(BULLET, ''), topics: [] }
    } else if (headingLike && current.topics.length === 0 && current.name === 'Syllabus Topics') {
      current.name = line.replace(BULLET, '')
    } else {
      const topic = line.replace(BULLET, '').replace(/\s+/g, ' ').trim()
      if (topic.length >= 3 && !current.topics.includes(topic)) current.topics.push(topic)
    }
  }
  if (current.topics.length) sections.push(current)
  const cleanSections = sections.filter(section => section.topics.length)
  if (!cleanSections.length) throw new Error('Could not find syllabus topics in this PDF. Try a text-based syllabus PDF.')
  return cleanSections
}
