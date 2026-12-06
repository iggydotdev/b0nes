// src/framework/utils/build/generateRoute.js
import { routeOutputPath, writeOutputFile } from './outputPath.js';
import { pageAssetBasePath } from '../../shared/pageAssetPath.js';
import { buildPathname } from './buildPathName.js';
import { compose } from '../../core/compose.js';
import { renderPage } from '../../core/render.js';

/**
 * Generate a static route to HTML file
 * @param {Object} route - Route object with pattern, components, meta
 * @param {string} outputDir - Output directory (default: public)
 * @param {function} [dataSource] - Option data source for dynamic routes 
 * @returns {Object} - Generated file info
 */
export const generateRoute = async (route, outputDir='public', dataSource, options = {}) => {

    if (dataSource) {
        const generated = [];
      
        for (const data of dataSource) {
            // Replace :param with actual value
            const pathname = buildPathname(route.pattern.pathname, data);
            
            // Get components (may be function)
            const components = typeof route.components === 'function' 
                ? await route.components(data)
                : route.components;
            
            // Build file path
            let filePath = pathname;
            if (filePath === '/') {
                filePath = 'index.html';
            } else if (!filePath.endsWith('.html')) {
                filePath = `${filePath.replace(/\/$/, '')}/index.html`;
            }
            
            const fullPath = routeOutputPath(outputDir, pathname);
            try {
                // Compose components
                const assetBasePath = pageAssetBasePath(route.filePath, pathname, options.pagesDir);
                const resolvedRoute = { ...route, pattern: { pathname } };
                const content = compose(components, { route: resolvedRoute, assetBasePath, strict: !options.allowRenderErrors });
                
                const resolvedMeta = typeof route.meta === 'function'
                    ? await route.meta(data)
                    : {
                        ...(route.meta || {}),
                        ...(data && typeof data === 'object' && data.title !== undefined ? { title: data.title } : {}),
                        ...(data && typeof data === 'object' && data.description !== undefined ? { description: data.description } : {})
                    };
                const meta = {
                    ...(resolvedMeta || {}),
                    currentPath: pathname,
                    assetBasePath
                };
                
                // Render with resolved paths
                const html = renderPage(content, meta);
    
                // Write file
                writeOutputFile(outputDir, fullPath, html);
    
                console.log(`✓ ${pathname} → ${filePath}`);
                
                const result = {
                    path: pathname,
                    file: fullPath,
                    data
                };
                
                generated.push(result);
            } catch (error) {
                throw new Error(`Failed to generate ${pathname}: ${error.message}`, { cause: error });
            }
        } 
        return generated;
    }

    // Get pathname from URLPattern
    const pathname = route.pattern.pathname;
    
    // Skip framework runtime and asset paths
    if (pathname.startsWith('/assets/')) {
        console.warn(`⚠️  Skipping asset path "${pathname}" (framework runtime)`);
        return null;
    }
    
    // Skip dynamic routes
    if (pathname.includes(':')) {
        console.warn(`⚠️  Route "${pathname}" has dynamic params`);
        return null;
    }

    // Skip routes without components
    if (route.components === undefined || !Array.isArray(route.components)) {
        console.warn(`⚠️  Route "${pathname}" has no components, skipping`);
        return null;
    }

    try {
        // Build file path
        let filePath = pathname;
        if (filePath === '/') {
            filePath = 'index.html';
        } else if (!filePath.endsWith('.html')) {
            filePath = `${filePath.replace(/\/$/, '')}/index.html`;
        }
        
        const fullPath = routeOutputPath(outputDir, pathname);
        // Compose components to HTML
        const assetBasePath = pageAssetBasePath(route.filePath, pathname, options.pagesDir);
        const content = compose(route.components, { route, assetBasePath, strict: !options.allowRenderErrors });
        
        // ✨ THE FIX: Pass currentPath in meta for asset resolution
        const meta = {
            ...(route.meta || {}),
            currentPath: pathname,
            assetBasePath
        };
        
        // Render full page with context-aware asset paths
        const html = renderPage(content, meta);

        // Write file
        writeOutputFile(outputDir, fullPath, html);

        console.log(`✓ ${pathname} → ${filePath}`);

        return {
            path: pathname,
            file: fullPath,
        };
    } catch (error) {
        throw new Error(`Failed to generate ${pathname}: ${error.message}`);
    }
};