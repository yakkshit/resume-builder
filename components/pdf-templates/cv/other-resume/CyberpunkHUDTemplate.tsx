import React from "react"
import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer"
import type { ResumeData } from "@/lib/types"
import { getResumeSectionTitles } from "@/lib/resume-section-titles"

/**
 * Cyberpunk HUD / Netrunner Console Resume Template
 * Crafted specifically as an ultra-stylish, futuristic single-page resume:
 * - Obsidian dark chassis (#080C14) with Neon Cyan (#00F0FF) & Neon Magenta (#FF0055) accents
 * - Holographic Operative Telemetry Header with Comms & Signal Grid
 * - 2-Column Tactical HUD layout designed to tightly budget and guarantee 1-page fit
 * - Styled cyberware skill badges, mission combat logs, and commendation medals
 */
const styles = StyleSheet.create({
  page: {
    padding: 12,
    fontFamily: "Courier",
    fontSize: 7.2,
    color: "#CBD5E1",
    backgroundColor: "#06090F",
    lineHeight: 1.2,
  },
  hudChassis: {
    backgroundColor: "#0B0F19",
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#00F0FF",
    padding: 10,
    flex: 1,
    flexDirection: "column",
  },
  // Top Telemetry Bar
  telemetryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#1E293B",
    paddingBottom: 4,
    marginBottom: 8,
  },
  telemetryText: {
    fontSize: 6.5,
    fontFamily: "Courier-Bold",
    color: "#00F0FF",
    letterSpacing: 0.8,
  },
  telemetryStatus: {
    fontSize: 6.5,
    fontFamily: "Courier-Bold",
    color: "#00FF66",
    letterSpacing: 0.5,
  },

  // Operative Header
  headerContainer: {
    flexDirection: "row",
    backgroundColor: "#0E1526",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#1E293B",
    padding: 8,
    marginBottom: 8,
    gap: 8,
    alignItems: "center",
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#00F0FF",
    backgroundColor: "#06090F",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImg: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  avatarGlyph: {
    fontSize: 14,
    fontFamily: "Courier-Bold",
    color: "#00F0FF",
  },
  headerMain: {
    flex: 1,
  },
  operativeTag: {
    fontSize: 6,
    color: "#FF0055",
    fontFamily: "Courier-Bold",
    letterSpacing: 1,
    marginBottom: 1,
  },
  candidateName: {
    fontSize: 15,
    fontFamily: "Courier-Bold",
    color: "#FFFFFF",
    letterSpacing: 0.8,
    lineHeight: 1.1,
  },
  candidateRole: {
    fontSize: 8.5,
    fontFamily: "Courier-Bold",
    color: "#00F0FF",
    marginTop: 2,
    marginBottom: 3,
  },
  contactGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  contactItem: {
    fontSize: 6.5,
    color: "#94A3B8",
    fontFamily: "Courier",
  },
  contactHighlight: {
    color: "#FFE600",
    fontFamily: "Courier-Bold",
  },

  // Main 2-Column Grid
  mainGrid: {
    flexDirection: "row",
    flex: 1,
    gap: 8,
  },

  // Left Column (Sidebar ~34%)
  leftColumn: {
    width: "35%",
    flexDirection: "column",
    gap: 6,
  },

  // Right Column (Main ~65%)
  rightColumn: {
    width: "65%",
    flexDirection: "column",
    gap: 6,
  },

  // Cyber HUD Cards
  hudCard: {
    backgroundColor: "#0E1526",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#1E293B",
    padding: 6,
  },
  hudCardActive: {
    borderColor: "#00F0FF",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#1E293B",
    paddingBottom: 3,
    marginBottom: 5,
  },
  cardTitle: {
    fontSize: 7.5,
    fontFamily: "Courier-Bold",
    color: "#00F0FF",
    letterSpacing: 0.6,
  },
  cardBadge: {
    fontSize: 5.5,
    fontFamily: "Courier-Bold",
    color: "#FF0055",
    backgroundColor: "#2A0E1E",
    paddingVertical: 1,
    paddingHorizontal: 4,
    borderRadius: 3,
  },

  // Text content
  summaryText: {
    fontSize: 6.8,
    color: "#CBD5E1",
    lineHeight: 1.25,
  },

  // Skills Pills
  skillsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 3,
  },
  skillPill: {
    backgroundColor: "#161F36",
    borderWidth: 0.8,
    borderColor: "#00F0FF",
    borderRadius: 3,
    paddingVertical: 1.5,
    paddingHorizontal: 4,
  },
  skillText: {
    fontSize: 6.2,
    fontFamily: "Courier-Bold",
    color: "#E2E8F0",
  },

  // Timeline / Experience Items
  missionItem: {
    marginBottom: 5,
    paddingBottom: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: "#1E293B",
  },
  missionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 1,
  },
  missionRole: {
    fontSize: 7.8,
    fontFamily: "Courier-Bold",
    color: "#FFFFFF",
    flex: 1,
  },
  missionCompany: {
    fontSize: 7.2,
    fontFamily: "Courier-Bold",
    color: "#FF0055",
  },
  missionDates: {
    fontSize: 6,
    fontFamily: "Courier-Bold",
    color: "#FFE600",
    backgroundColor: "#262208",
    paddingVertical: 1,
    paddingHorizontal: 3,
    borderRadius: 2,
    alignSelf: "flex-start",
    marginTop: 1,
    marginBottom: 2,
  },
  bulletRow: {
    flexDirection: "row",
    gap: 4,
    marginTop: 1.5,
  },
  bulletMarker: {
    fontSize: 6.5,
    color: "#00FF66",
    fontFamily: "Courier-Bold",
  },
  bulletText: {
    fontSize: 6.7,
    color: "#94A3B8",
    flex: 1,
    lineHeight: 1.2,
  },

  // Projects
  projectItem: {
    marginBottom: 4,
    backgroundColor: "#0A0F1D",
    padding: 4,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: "#1E293B",
  },
  projectName: {
    fontSize: 7.4,
    fontFamily: "Courier-Bold",
    color: "#00F0FF",
    marginBottom: 1,
  },
  projectDesc: {
    fontSize: 6.5,
    color: "#CBD5E1",
    lineHeight: 1.2,
  },

  // Education & Achievements
  eduItem: {
    marginBottom: 3,
  },
  eduDegree: {
    fontSize: 7,
    fontFamily: "Courier-Bold",
    color: "#FFFFFF",
  },
  eduSchool: {
    fontSize: 6.4,
    color: "#94A3B8",
  },
  eduYear: {
    fontSize: 5.8,
    color: "#FFE600",
    fontFamily: "Courier",
  },

  achieveItem: {
    flexDirection: "row",
    gap: 4,
    marginBottom: 2.5,
    alignItems: "flex-start",
  },
  achieveIcon: {
    fontSize: 6,
    color: "#FFE600",
    fontFamily: "Courier-Bold",
  },
  achieveText: {
    fontSize: 6.4,
    color: "#CBD5E1",
    flex: 1,
  },

  // Bottom HUD Footer
  hudFooter: {
    marginTop: "auto",
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: "#1E293B",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 5.8,
    color: "#64748B",
    fontFamily: "Courier",
  },
  footerStatus: {
    fontSize: 5.8,
    color: "#00FF66",
    fontFamily: "Courier-Bold",
  },
})

interface CyberpunkHUDTemplateProps {
  resumeData: ResumeData
  language?: string
}

export const CyberpunkHUDTemplate = ({ resumeData, language }: CyberpunkHUDTemplateProps) => {
  const titles = getResumeSectionTitles(language || resumeData.language || "en")
  const basicInfo = resumeData.basicInfo || {}
  const experience = (resumeData.experience || []).slice(0, 3) // Compact 3 positions for guaranteed 1-page fit
  const education = (resumeData.education || []).slice(0, 2)
  const skills = (resumeData.skills || []).slice(0, 14)
  const projects = (resumeData.projects || []).slice(0, 2)
  const achievements = (resumeData.achievements || []).slice(0, 2)

  const initials = basicInfo.name
    ? basicInfo.name
        .split(" ")
        .map((n: string) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "CP"

  return (
    <Document title={`${basicInfo.name || "Operative"} - Cyberpunk HUD Resume`} author="Antigravity Cyber Terminal">
      <Page size="A4" style={styles.page}>
        <View style={styles.hudChassis}>
          {/* Top Telemetry Header */}
          <View style={styles.telemetryBar}>
            <Text style={styles.telemetryText}>// NETRUNNER TERMINAL // PROTOCOL v4.2 // SECURITY: CLEARANCE-A</Text>
            <Text style={styles.telemetryStatus}>SYS.ONLINE [SYNC 100%]</Text>
          </View>

          {/* Operative Header Card */}
          <View style={styles.headerContainer}>
            <View style={styles.avatarBox}>
              {basicInfo.profilePicture ? (
                <Image src={basicInfo.profilePicture} style={styles.avatarImg} />
              ) : (
                <Text style={styles.avatarGlyph}>{initials}</Text>
              )}
            </View>

            <View style={styles.headerMain}>
              <Text style={styles.operativeTag}>&gt; TARGET PROFILE // OPERATIVE DATA</Text>
              <Text style={styles.candidateName}>{basicInfo.name || "Alex Morgan"}</Text>
              <Text style={styles.candidateRole}>
                {basicInfo.title || "Full-Stack & Cloud Systems Engineer"}
              </Text>

              <View style={styles.contactGrid}>
                {basicInfo.email && (
                  <Text style={styles.contactItem}>
                    COMMS: <Text style={styles.contactHighlight}>{basicInfo.email}</Text>
                  </Text>
                )}
                {basicInfo.phone && (
                  <Text style={styles.contactItem}>
                    FREQ: <Text style={styles.contactHighlight}>{basicInfo.phone}</Text>
                  </Text>
                )}
                {basicInfo.location && (
                  <Text style={styles.contactItem}>
                    SECTOR: <Text style={styles.contactHighlight}>{basicInfo.location}</Text>
                  </Text>
                )}
                {basicInfo.website && (
                  <Text style={styles.contactItem}>
                    UPLINK: <Text style={styles.contactHighlight}>{basicInfo.website.replace(/^https?:\/\//, "")}</Text>
                  </Text>
                )}
              </View>
            </View>
          </View>

          {/* 2-Column Tactical HUD Layout */}
          <View style={styles.mainGrid}>
            {/* Left Column (Tactical Sidebar) */}
            <View style={styles.leftColumn}>
              {/* Summary */}
              {basicInfo.summary && (
                <View style={styles.hudCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// {titles.summary.toUpperCase()}</Text>
                    <Text style={styles.cardBadge}>CORE</Text>
                  </View>
                  <Text style={styles.summaryText}>{basicInfo.summary}</Text>
                </View>
              )}

              {/* Skills */}
              {skills.length > 0 && (
                <View style={[styles.hudCard, styles.hudCardActive]}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// {titles.skills.toUpperCase()}</Text>
                    <Text style={styles.cardBadge}>MATRIX</Text>
                  </View>
                  <View style={styles.skillsGrid}>
                    {skills.map((skill, idx) => (
                      <View key={`sk-${idx}`} style={styles.skillPill}>
                        <Text style={styles.skillText}>{skill}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Education */}
              {education.length > 0 && (
                <View style={styles.hudCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// {titles.education.toUpperCase()}</Text>
                    <Text style={styles.cardBadge}>ACADEMY</Text>
                  </View>
                  {education.map((edu, idx) => (
                    <View key={`edu-${idx}`} style={styles.eduItem}>
                      <Text style={styles.eduDegree}>{edu.degree || edu.field}</Text>
                      <Text style={styles.eduSchool}>{edu.institution}</Text>
                      <Text style={styles.eduYear}>
                        {edu.startDate} - {edu.endDate || "Present"}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Languages */}
              {Array.isArray(basicInfo.languages) && basicInfo.languages.length > 0 && (
                <View style={styles.hudCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// {titles.languages.toUpperCase()}</Text>
                    <Text style={styles.cardBadge}>LINGO</Text>
                  </View>
                  <View style={styles.skillsGrid}>
                    {basicInfo.languages.map((lng, idx) => (
                      <View key={`lang-${idx}`} style={[styles.skillPill, { borderColor: "#FFE600" }]}>
                        <Text style={[styles.skillText, { color: "#FFE600" }]}>{String(lng)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Right Column (Mission Combat Log & Projects) */}
            <View style={styles.rightColumn}>
              {/* Experience Missions */}
              {experience.length > 0 && (
                <View style={[styles.hudCard, styles.hudCardActive]}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// COMBAT & MISSION LOG ({titles.experience.toUpperCase()})</Text>
                    <Text style={styles.cardBadge}>ACTIVE</Text>
                  </View>

                  {experience.map((exp, idx) => (
                    <View key={`exp-${idx}`} style={styles.missionItem}>
                      <View style={styles.missionHeader}>
                        <Text style={styles.missionRole}>{exp.position || "Senior Engineer"}</Text>
                        <Text style={styles.missionCompany}>{exp.company}</Text>
                      </View>
                      <Text style={styles.missionDates}>
                        [{exp.startDate} -&gt; {exp.endDate || "Present"}]
                      </Text>
                      {Array.isArray(exp.highlights) &&
                        exp.highlights.slice(0, 3).map((h, hIdx) => (
                          <View key={`hl-${hIdx}`} style={styles.bulletRow}>
                            <Text style={styles.bulletMarker}>⚡</Text>
                            <Text style={styles.bulletText}>{h}</Text>
                          </View>
                        ))}
                    </View>
                  ))}
                </View>
              )}

              {/* Key Projects */}
              {projects.length > 0 && (
                <View style={styles.hudCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// SPECIAL OPS ARCHIVES ({titles.projects.toUpperCase()})</Text>
                    <Text style={styles.cardBadge}>OPS</Text>
                  </View>

                  {projects.map((proj, idx) => (
                    <View key={`proj-${idx}`} style={styles.projectItem}>
                      <Text style={styles.projectName}>
                        &gt; {proj.name} {proj.startDate ? `[${proj.startDate}]` : ""}
                      </Text>
                      <Text style={styles.projectDesc}>{proj.description}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Achievements */}
              {achievements.length > 0 && (
                <View style={styles.hudCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>// COMMENDATIONS ({titles.achievements.toUpperCase()})</Text>
                    <Text style={styles.cardBadge}>RANK</Text>
                  </View>

                  {achievements.map((ach, idx) => (
                    <View key={`ach-${idx}`} style={styles.achieveItem}>
                      <Text style={styles.achieveIcon}>★</Text>
                      <Text style={styles.achieveText}>
                        <Text style={{ fontFamily: "Courier-Bold", color: "#FFFFFF" }}>{ach.title}: </Text>
                        {ach.description}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>

          {/* Bottom HUD Footer */}
          <View style={styles.hudFooter}>
            <Text style={styles.footerText}>SYS.SEC // ENCRYPTED SHA-256 // TERMINAL HUD SINGLE-PAGE</Text>
            <Text style={styles.footerStatus}>// ALL SYSTEMS OPERATIONAL</Text>
          </View>
        </View>
      </Page>
    </Document>
  )
}
