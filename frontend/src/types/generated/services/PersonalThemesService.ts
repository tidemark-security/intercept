/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { NamedTheme } from '../models/NamedTheme';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class PersonalThemesService {
    /**
     * List Themes
     * @returns NamedTheme Successful Response
     * @throws ApiError
     */
    public static listPersonalThemes(): CancelablePromise<Array<NamedTheme>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/personal-themes',
        });
    }
    /**
     * Save Theme
     * @returns void
     * @throws ApiError
     */
    public static savePersonalTheme({
        requestBody,
    }: {
        requestBody: NamedTheme,
    }): CancelablePromise<void> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/v1/personal-themes',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Delete Theme
     * @returns void
     * @throws ApiError
     */
    public static deletePersonalTheme({
        name,
    }: {
        name: string,
    }): CancelablePromise<void> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/personal-themes',
            query: {
                'name': name,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
