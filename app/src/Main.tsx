import { render } from 'preact'
import { lazy, ErrorBoundary } from 'preact-iso'
import { Route, Switch } from 'wouter-preact'

import { ShaddProvider } from './lib/shadd.tsx'
import { TooltipProvider } from './components/ui/tooltip.tsx'

import V1 from './components/routes/oauth/V1.tsx'

import './global.css'

const Landing = lazy(() => import('./components/routes/Landing.tsx'))
const Auth = lazy(() => import('./components/routes/Auth.tsx'))
const Home = lazy(() => import('./components/routes/Home.tsx'))
const Users = lazy(() => import('./components/routes/apps/[id]/Users.tsx'))
const Docs = lazy(() => import('./components/routes/apps/[id]/Docs.tsx'))
const UserKeys = lazy(() => import('./components/routes/apps/[id]/UserKeys.tsx'))
const Keys = lazy(() => import('./components/routes/Keys.tsx'))
const ApiDocs = lazy(() => import('./components/routes/ApiDocs.tsx'))
const Account = lazy(() => import('./components/routes/Account.tsx'))
const LoginCode = lazy(() => import('./components/routes/LoginCode.tsx'))
const Apps = lazy(() => import('./components/routes/apps/Apps.tsx'))
const App = lazy(() => import('./components/routes/apps/[id]/App.tsx'))
const OAuth2 = lazy(() => import('./components/routes/apps/[id]/OAuth2.tsx'))

if (location.pathname === '/home' && localStorage.getItem('openApps')) history.replaceState({}, '', '/apps')

render(<TooltipProvider>
    <ErrorBoundary>
        <Switch>
            <Route path='/' component={Landing} />

            <Route path='/auth' component={Auth} />

            <Route path='/home' component={Home} />
            <Route path='/account' component={Account} />
            <Route path='/apps' component={Apps} />
            <Route path='/keys' component={Keys} />
            <Route path='/docs' component={ApiDocs} />
            <Route path='/code' component={LoginCode} />

            <Route path='/apps/:id'>{(params) => <App key={params.id} />}</Route>
            <Route path='/apps/:id/oauth2'>{(params) => <OAuth2 key={params.id} />}</Route>
            <Route path='/apps/:id/users'>{(params) => <Users key={params.id} />}</Route>
            <Route path='/apps/:id/keys'>{(params) => <UserKeys key={params.id} />}</Route>
            <Route path='/apps/:id/docs'>{(params) => <Docs key={params.id} />}</Route>

            <Route path='/oauth/v1' component={V1} />

            <Route path='*'>
                <div className='flex flex-col justify-center items-center gap-2 h-screen w-screen'>
                    <h1 className='text-4xl font-extrabold tracking-tight text-primary'>voauth</h1>
                    <h2>404 not found</h2>
                </div>
            </Route>
        </Switch>
    </ErrorBoundary>

    <ShaddProvider />
</TooltipProvider>, document.getElementById('root')!);