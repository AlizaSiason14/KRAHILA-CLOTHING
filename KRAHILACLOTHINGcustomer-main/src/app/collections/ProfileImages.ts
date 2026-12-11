import type { Access, CollectionConfig } from 'payload'

const isProfileImageOwner: Access = ({ req }) => {
  if (req.user?.collection !== 'users') return false
  return { owner: { equals: req.user.id } }
}

export const ProfileImages: CollectionConfig = {
  slug: 'profile-images',
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    delete: isProfileImageOwner,
    read: () => true,
    update: isProfileImageOwner,
  },
  admin: {
    hidden: true,
    useAsTitle: 'alt',
  },
  hooks: {
    beforeValidate: [
      ({ data, operation, req }) => {
        if (operation === 'create' && req.user?.collection === 'users') {
          return { ...data, owner: req.user.id }
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: {
        create: ({ req }) => req.user?.collection === 'users',
        read: () => false,
        update: () => false,
      },
    },
  ],
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate')
      return headers
    },
  },
}
