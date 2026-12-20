#!/bin/sh
# Joins the source parts into www/app.js
cd "$(dirname "$0")" && cat src/*.js > www/app.js
