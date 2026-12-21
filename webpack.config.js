const path = require('path');
const HtmlWebPackPlugin = require("html-webpack-plugin");
const CopyPlugin = require('copy-webpack-plugin');
const { stampAllImages } = require('./scripts/stampImageComments');

class StampImagesPlugin {
    apply(compiler) {
        const runStamp = () => {
            stampAllImages(__dirname);
        };
        compiler.hooks.beforeRun.tap('StampImagesPlugin', runStamp);
        compiler.hooks.watchRun.tap('StampImagesPlugin', runStamp);
    }
}

module.exports = {
    resolve: {
        alias: {
            'pixi.js$': path.resolve(__dirname, 'src/pixi.js'),
        },
    },
    module: {
        rules: [
            {
                test: /\.(js)$/,
                exclude: /node_modules/,
                use: {
                    loader: "babel-loader"
                }
            },
            {
                test: /\.html$/,
                use: {
                    loader: 'html-loader'
                }
            }
        ]
    },
    devtool: 'source-map',

    plugins: [
        new StampImagesPlugin(),

        new HtmlWebPackPlugin({
            template: "./index.html",
            filename: "./index.html"
        }),

        new CopyPlugin({
            patterns: [
                {from: "./resources/", to: './resources/'},
            ],
        })
    ]
};