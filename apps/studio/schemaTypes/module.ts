import {defineArrayMember, defineField, defineType} from 'sanity'

/** A module groups skills. module-review spawns one skill-review per skill here. */
export const module = defineType({
  name: 'module',
  title: 'Module',
  type: 'document',
  fields: [
    defineField({name: 'title', type: 'string', validation: (rule) => rule.required()}),
    defineField({
      name: 'skills',
      type: 'array',
      of: [defineArrayMember({type: 'reference', to: [{type: 'skill'}]})],
    }),
  ],
})
