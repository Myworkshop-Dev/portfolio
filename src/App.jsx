import './components/sections.css'
import Nav from './components/Nav.jsx'
import Hero from './components/Hero.jsx'
import { About, Skills, Experience, Projects, Education, Contact, Footer } from './components/Sections.jsx'

import { profile } from './data/profile.js'
import { skills } from './data/skills.js'
import { experience } from './data/experience.js'
import { projects } from './data/projects.js'
import { education } from './data/education.js'

export default function App() {
  const hasProjects = projects.length > 0

  const links = [
    { id: 'about', label: 'About' },
    { id: 'skills', label: 'Skills' },
    { id: 'experience', label: 'Experience' },
    ...(hasProjects ? [{ id: 'projects', label: 'Projects' }] : []),
    { id: 'contact', label: 'Contact' },
  ]

  return (
    <>
      <Nav links={links} profile={profile} />
      <main>
        <Hero profile={profile} />
        <About profile={profile} />
        <Skills skills={skills} />
        <Experience experience={experience} />
        {hasProjects && <Projects projects={projects} />}
        <Education education={education} />
        <Contact profile={profile} />
      </main>
      <Footer profile={profile} />
    </>
  )
}
