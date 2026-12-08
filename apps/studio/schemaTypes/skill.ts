import {defineArrayMember, defineField, defineType} from 'sanity'

/**
 * A skill: the base unit of the curriculum. The skill-review workflow's
 * final-approval guard locks `title`, `body` and `objectives`, so keep these
 * field names in step with workflows/skill-review.ts.
 */
export const skill = defineType({
  name: 'skill',
  title: 'Skill',
  type: 'document',
  fields: [
    defineField({name: 'title', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'body', title: 'Lesson content', type: 'array', of: [defineArrayMember({type: 'block'})]}),
    defineField({name: 'objectives', title: 'Learning objectives', type: 'array', of: [defineArrayMember({type: 'string'})]}),
  ],
  preview: {select: {title: 'title', objectives: 'objectives'}, prepare: ({title, objectives}) => ({
    title,
    subtitle: Array.isArray(objectives) ? `${objectives.length} objective(s)` : 'No objectives yet',
  })},
})
