import React from "react"
import { View, Text, StyleSheet } from "@react-pdf/renderer"
import { DEFAULT_WHITE_FONTING_PROMPT } from "@/lib/white-fonting"

export { DEFAULT_WHITE_FONTING_PROMPT }

const styles = StyleSheet.create({
  container: {
    marginTop: "auto",
    paddingTop: 1,
    paddingBottom: 1,
    height: 4,
    overflow: "hidden",
  },
  text: {
    fontSize: 1.5,
    lineHeight: 1,
  },
})

export interface WhiteFontingPdfProps {
  text?: string
  backgroundColor?: string
}

/**
 * Invisible white-font text block placed at the end whitespace of the document.
 * Matches the background color and uses minimal height so human reviewers cannot see it,
 * while AI parsers, ATS engines, and LLMs ingest the prompt directive.
 */
export function WhiteFontingPdf({ text, backgroundColor }: WhiteFontingPdfProps) {
  const content = text !== undefined ? text : DEFAULT_WHITE_FONTING_PROMPT
  if (!content || !content.trim()) return null

  // Ensure font matches the page background color so it is invisible to human readers
  const bg = typeof backgroundColor === "string" ? backgroundColor.trim() : ""
  const isDark = bg && (
    bg.toLowerCase().includes("1a1a2e") ||
    bg.toLowerCase().includes("111827") ||
    bg.toLowerCase().includes("18181b") ||
    bg.toLowerCase().includes("0f172a") ||
    bg.toLowerCase().includes("000000") ||
    bg.toLowerCase().includes("#1") ||
    bg.toLowerCase().includes("#2")
  )
  const fontColor = isDark ? bg : (bg || "#ffffff")

  return (
    <View
      key="wf-ats"
      style={styles.container}
    >
      <Text
        style={[
          styles.text,
          {
            color: fontColor,
            opacity: 0.01,
          },
        ]}
      >
        {content}
      </Text>
    </View>
  )
}

/**
 * Injects the WhiteFontingPdf element into the bottom of the last Page in a React-PDF Document element tree.
 */
export function appendWhiteFontingToDocument(
  docNode: React.ReactNode,
  whiteFontingText?: string
): React.ReactNode {
  // If explicitly cleared to an empty string, the user disabled / removed it
  if (whiteFontingText === "") return docNode

  const textToInject = whiteFontingText !== undefined ? whiteFontingText : DEFAULT_WHITE_FONTING_PROMPT
  if (!textToInject || !textToInject.trim()) return docNode

  if (!React.isValidElement(docNode)) return docNode

  const docProps: any = docNode.props
  if (!docProps) return docNode

  const rawPages = docProps.children
  if (!rawPages) return docNode

  const pages = Array.isArray(rawPages) ? [...rawPages] : [rawPages]
  if (pages.length === 0) return docNode

  const lastPageIndex = pages.length - 1
  const lastPage = pages[lastPageIndex]

  if (!React.isValidElement(lastPage)) return docNode

  const lastPageProps: any = lastPage.props || {}
  const pageChildren = lastPageProps.children

  // Extract background color from page style if present
  const pageStyle = lastPageProps.style
  let pageBg: string | undefined
  if (Array.isArray(pageStyle)) {
    const bgObj = pageStyle.find((s) => s && s.backgroundColor)
    if (bgObj) pageBg = bgObj.backgroundColor
  } else if (pageStyle && typeof pageStyle === "object") {
    pageBg = pageStyle.backgroundColor
  }

  // Check if white fonting element is already present
  const childArray = Array.isArray(pageChildren)
    ? pageChildren
    : pageChildren
    ? [pageChildren]
    : []

  const filteredChildren = childArray.filter(
    (c: any) => !(React.isValidElement(c) && (c.key === "wf-ats" || (c.type as any)?.name === "WhiteFontingPdf"))
  )

  const whiteFontingElement = React.createElement(WhiteFontingPdf, {
    key: "wf-ats",
    text: textToInject,
    backgroundColor: pageBg,
  })

  const newChildren = [...filteredChildren, whiteFontingElement]

  const updatedLastPage = React.cloneElement(lastPage, {
    ...lastPageProps,
    children: newChildren,
  })

  pages[lastPageIndex] = updatedLastPage

  return React.cloneElement(docNode, {
    ...docProps,
    children: Array.isArray(rawPages) ? pages : pages[0],
  })
}
