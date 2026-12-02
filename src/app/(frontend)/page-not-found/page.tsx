import NotFound from '../not-found'

/** The page shown, with a 404 status, for any address that does not exist. Reached only through the proxy. */
export const metadata = { title: 'Page not found', robots: { index: false, follow: true } }
export default NotFound
