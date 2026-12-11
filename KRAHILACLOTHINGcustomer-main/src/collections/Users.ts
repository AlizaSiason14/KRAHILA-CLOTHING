import type { Access, CollectionConfig } from 'payload'

const isAppUser: Access = ({ req }) => {
  if (req.user?.collection !== 'users') return false
  return { id: { equals: req.user.id } }
}

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    create: () => true,
    delete: isAppUser,
    read: isAppUser,
    update: isAppUser,
  },
  admin: {
    hidden: true,
    useAsTitle: 'email',
  },
  auth: {
    lockTime: 600000,
    maxLoginAttempts: 5,
    tokenExpiration: 7200,
  },
  fields: [
    {
      name: 'fullName',
      type: 'text',
      required: true,
    },
    {
      name: 'avatar',
      type: 'upload',
      relationTo: 'profile-images',
      access: {
        create: () => false,
        update: ({ req }) =>
          req.user?.collection === 'users' &&
          req.context.allowProfileImageUpdate === true,
      },
    },
  ],
  versions: false,
}
